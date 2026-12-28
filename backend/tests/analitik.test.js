const http = require("http");
const { app, request, tokenUntuk, auth } = require("./helpers");
const { sequelize } = require("../models");
const { perbaruiMalam, jadwalkanAnalitik } = require("../jobs/analitikMalam");
const { permintaanRun } = require("../helpers/analitik");
const waktu = require("../helpers/waktu");

// Service analitik palsu: menggantikan service Python agar tes backend tidak bergantung padanya.
let admin, kasir, server, balas, diterima, badan, kunci;

beforeAll(async () => {
  admin = await tokenUntuk("admin@kosanmantan.id");
  kasir = await tokenUntuk("andi@kosanmantan.id");
  server = http.createServer((req, res) => {
    let isi = "";
    req.on("data", (c) => (isi += c));
    req.on("end", () => {
      diterima.push(`${req.method} ${req.url}`);
      badan.push(isi);
      kunci.push(req.headers.authorization);
      balas(req, res);
    });
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  process.env.ANALYTICS_URL = `http://127.0.0.1:${server.address().port}/`;
});

beforeEach(() => {
  diterima = [];
  badan = [];
  kunci = [];
  delete process.env.ANALYTICS_TIMEOUT_MS;
  delete process.env.ANALYTICS_TOKEN;
  delete process.env.CRON_SECRET;
});

afterAll(async () => {
  waktu.atur(null);
  delete process.env.ANALYTICS_URL;
  await new Promise((r) => server.close(r));
  await sequelize.close();
});

const json = (status, isi) => (req, res) => {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(isi));
};
const perbarui = (token = admin) => request(app).post("/analitik/perbarui").set(auth(token));
const HASIL = { message: "Model analitik diperbarui", dibuat_pada: "2026-12-04T16:30:00+00:00", jumlah: { prediksi_menu: 8, forecasting: 30, forecast_bahan: 300 }, evaluasi: [] };

test("hanya admin yang boleh memperbarui", async () => {
  balas = json(200, HASIL);
  expect((await perbarui(kasir)).status).toBe(403);
  expect(diterima).toEqual([]);
});

test("memanggil POST /run di service analitik dan meneruskan hasilnya", async () => {
  balas = json(200, HASIL);
  const res = await perbarui();
  expect(res.status).toBe(200);
  expect(res.body).toEqual({ ...HASIL, message: "Prediksi dan forecasting diperbarui" });
  expect(diterima).toEqual(["POST /run"]);
});

test("pesan dari service diteruskan (data kurang 422, sedang berjalan 409)", async () => {
  balas = json(422, { detail: "Data transaksi belum cukup untuk melatih model: butuh minimal 56 hari, baru ada 7 hari." });
  let res = await perbarui();
  expect([res.status, res.body.message]).toEqual([422, "Data transaksi belum cukup untuk melatih model: butuh minimal 56 hari, baru ada 7 hari."]);
  balas = json(409, { detail: "Model sedang diperbarui, coba lagi sebentar lagi" });
  res = await perbarui();
  expect([res.status, res.body.message]).toEqual([409, "Model sedang diperbarui, coba lagi sebentar lagi"]);
});

test("service error → 502", async () => {
  balas = (req, res) => {
    res.writeHead(500, { "Content-Type": "text/plain" });
    res.end("Internal Server Error");
  };
  const res = await perbarui();
  expect([res.status, res.body.message]).toEqual([502, "Service analitik gagal memproses data"]);
  balas = json(503, { detail: "Database tidak dapat dihubungi. Periksa koneksi PostgreSQL di backend/.env" });
  expect((await perbarui()).body).toEqual({ message: "Database tidak dapat dihubungi. Periksa koneksi PostgreSQL di backend/.env" });
});

test("service tidak aktif → 503", async () => {
  const asli = process.env.ANALYTICS_URL;
  const kosong = http.createServer();
  await new Promise((r) => kosong.listen(0, "127.0.0.1", r));
  const port = kosong.address().port;
  await new Promise((r) => kosong.close(r)); // port ini sekarang tidak didengarkan siapa pun
  process.env.ANALYTICS_URL = `http://127.0.0.1:${port}`;
  try {
    const res = await perbarui();
    expect([res.status, res.body.message]).toEqual([503, "Service analitik tidak aktif. Jalankan service di folder analytics terlebih dahulu."]);
  } finally {
    process.env.ANALYTICS_URL = asli;
  }
});

test("service terlalu lama → 504", async () => {
  process.env.ANALYTICS_TIMEOUT_MS = "200";
  balas = (req, res) => setTimeout(() => json(200, HASIL)(req, res), 1000);
  const res = await perbarui();
  expect([res.status, res.body.message]).toEqual([504, "Service analitik terlalu lama merespons. Coba lagi beberapa saat lagi."]);
});

describe("pembaruan otomatis tiap malam", () => {
  const catat = () => ({ log: jest.fn(), error: jest.fn(), warn: jest.fn() });

  test("berhasil dan gagal dicatat di log tanpa menghentikan server", async () => {
    const log = catat();
    balas = json(200, HASIL);
    expect(await perbaruiMalam(log)).toBe(true);
    expect(log.log).toHaveBeenCalledWith("[analitik] model diperbarui 2026-12-04T16:30:00+00:00");
    balas = json(422, { detail: "Data transaksi belum cukup" });
    expect(await perbaruiMalam(log)).toBe(false);
    expect(log.error).toHaveBeenCalledWith("[analitik] gagal memperbarui model: Data transaksi belum cukup");
  });

  test("jadwal: default 00.30 WIB, bisa dimatikan, jadwal salah ditolak", () => {
    const log = catat();
    const tugas = jadwalkanAnalitik(undefined, log);
    expect(tugas).not.toBeNull();
    tugas.destroy();
    expect(log.log).toHaveBeenCalledWith("[analitik] pembaruan otomatis terjadwal: 30 0 * * * (WIB)");
    expect(jadwalkanAnalitik("off", log)).toBeNull();
    expect(jadwalkanAnalitik("tiap malam", log)).toBeNull();
    expect(log.warn).toHaveBeenCalledWith("[analitik] ANALYTICS_CRON tidak valid: tiap malam");
  });
});

describe("tanggal acuan yang dikirim ke service", () => {
  test.each([
    ["2026-12-04T03:00:00Z", {}], // Jumat 10.00 WIB: hari ini belum selesai, data sampai kemarin
    ["2026-12-04T15:59:00Z", {}], // Jumat 22.59 WIB: kafe belum tutup
    ["2026-12-04T16:00:00Z", { hari_ini: "2026-12-05" }], // Jumat 23.00 WIB: kafe tutup, penjualan hari ini lengkap
    ["2026-12-04T17:30:00Z", {}], // Sabtu 00.30 WIB: jadwal malam, tanggal sudah berganti, data sampai Jumat
    ["2026-12-05T16:30:00Z", {}], // Sabtu 23.30 WIB: akhir pekan masih buka sampai 00.00
    ["2026-12-06T16:59:00Z", {}], // Minggu 23.59 WIB: akhir pekan masih buka sampai 00.00
    ["2026-12-07T16:00:00Z", { hari_ini: "2026-12-08" }], // Senin 23.00 WIB: kembali ke jam tutup hari kerja
  ])("%s → %p", (iso, harap) => {
    expect(permintaanRun(new Date(iso))).toEqual(harap);
  });

  test("pembaruan malam 00.30 WIB memakai penjualan hari sebelumnya", async () => {
    waktu.atur(new Date("2026-12-05T17:30:00Z"));
    balas = json(200, HASIL);
    await perbarui();
    waktu.atur(null);
    expect(badan).toEqual(["{}"]);
  });
});

describe("deploy (Vercel)", () => {
  // Cron paket Hobby bisa berjalan kapan saja dalam jam yang dijadwalkan (UTC).
  test("Cron Job Vercel selalu berjalan setelah kafe tutup, juga di akhir pekan", () => {
    const [cron] = require("../vercel.json").crons;
    const jamUtc = Number(cron.schedule.split(" ")[1]);
    for (let hari = 1; hari <= 7; hari++) {
      for (const menit of [0, 59]) {
        const jalan = new Date(Date.UTC(2026, 11, hari, jamUtc, menit));
        const wib = new Date(jalan.getTime() + 7 * 3600 * 1000);
        expect(wib.getUTCHours()).toBe(0); // 00.00-00.59 WIB: kafe sudah tutup dan tanggal sudah berganti
        expect(permintaanRun(jalan)).toEqual({}); // data lengkap sampai kemarin
      }
    }
  });

  // Database online ada di Singapura; bawaan Vercel (Washington) membuat setiap query menyeberang bolak-balik.
  test("backend dan service analitik berjalan di Singapura, dekat database", () => {
    expect(require("../vercel.json").regions).toEqual(["sin1"]);
    expect(require("../../analytics/vercel.json").regions).toEqual(["sin1"]);
  });

  // Jalur Cron mencatat hasil ke console; dibungkam agar keluaran tes tetap bersih.
  beforeEach(() => {
    jest.spyOn(console, "log").mockImplementation(() => {});
    jest.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => jest.restoreAllMocks());

  test("ANALYTICS_TOKEN dikirim ke service bila diisi", async () => {
    balas = json(200, HASIL);
    await perbarui();
    process.env.ANALYTICS_TOKEN = "rahasia-uji";
    await perbarui();
    expect(kunci).toEqual([undefined, "Bearer rahasia-uji"]);
  });

  test("service menolak token → 502 dengan pesan jelas, bukan 401 yang membuat admin ter-logout", async () => {
    balas = json(401, { detail: "Token analitik tidak valid" });
    const res = await perbarui();
    expect([res.status, res.body.message]).toEqual([
      502,
      "Service analitik menolak permintaan: ANALYTICS_TOKEN di backend dan di service analitik tidak sama.",
    ]);
  });

  const cron = (header) => {
    const req = request(app).get("/jadwal/analitik-malam");
    return header ? req.set("Authorization", header) : req;
  };

  test("Cron Job: nonaktif tanpa CRON_SECRET", async () => {
    balas = json(200, HASIL);
    expect((await cron("Bearer apa-saja")).status).toBe(404);
    expect(diterima).toEqual([]);
  });

  test("Cron Job: hanya jalan dengan CRON_SECRET yang benar", async () => {
    process.env.CRON_SECRET = "rahasia-cron-uji";
    balas = json(200, HASIL);
    expect((await cron()).status).toBe(401);
    expect((await cron("Bearer salah")).status).toBe(401);
    expect((await cron("rahasia-cron-uji")).status).toBe(401);
    expect(diterima).toEqual([]);
    const res = await cron("Bearer rahasia-cron-uji");
    expect([res.status, res.body.message]).toEqual([200, "Model analitik diperbarui"]);
    expect(diterima).toEqual(["POST /run"]);
  });

  test("Cron Job: kegagalan service dibalas 502", async () => {
    process.env.CRON_SECRET = "rahasia-cron-uji";
    balas = json(422, { detail: "Data transaksi belum cukup" });
    const res = await cron("Bearer rahasia-cron-uji");
    expect([res.status, res.body.message]).toEqual([502, "Gagal memperbarui model analitik"]);
  });
});
