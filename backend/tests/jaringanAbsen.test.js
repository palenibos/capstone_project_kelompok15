const { app, request, tokenUntuk, auth } = require("./helpers");
const { sequelize } = require("../models");
const waktu = require("../helpers/waktu");
const { normalisasiIp, saranJaringan, dalamJaringan, cekAlamat, nilaiTrustProxy } = require("../helpers/jaringan");

let admin, kasir, staff;
const KAFE = "203.0.113.5";
const LUAR = "198.51.100.7";
const PESAN = "Sambungkan ke WiFi Kosan Mantan untuk absen";
const wib = (t, j) => new Date(`${t}T${j}+07:00`);
const dari = (req, ip) => req.set("X-Forwarded-For", ip);
const atur = (body, ip = KAFE) => dari(request(app).put("/pengaturan/absen").set(auth(admin)), ip).send(body);
const absen = (jenis, token, ip) => dari(request(app).post(`/presensi/${jenis}`).set(auth(token)), ip);

beforeAll(async () => {
  app.set("trust proxy", true); // tes mensimulasikan IP karyawan lewat X-Forwarded-For
  [admin, kasir, staff] = await Promise.all(["admin@kosanmantan.id", "andi@kosanmantan.id", "budi@kosanmantan.id"].map((e) => tokenUntuk(e)));
});

afterAll(async () => {
  waktu.atur(null);
  await sequelize.query(`DELETE FROM presensi WHERE tanggal BETWEEN '2025-04-01' AND '2025-04-30'`);
  await sequelize.query(`DELETE FROM pengaturan WHERE kunci = 'absen_jaringan'`);
  await sequelize.close();
});

describe("alat bantu alamat jaringan", () => {
  test.each([
    ["", false], ["0", false], ["false", false], ["off", false], ["no", false], [undefined, false],
    ["1", 1], ["2", 2], [" true ", 1], ["yes", 1],
    ["loopback", "loopback"], ["10.0.0.1", "10.0.0.1"],
  ])("TRUST_PROXY %p dibaca sebagai %p", (teks, harap) => {
    expect(nilaiTrustProxy(teks)).toEqual(harap);
  });

  test.each([
    ["::ffff:203.0.113.5", "203.0.113.5"],
    ["::1", "127.0.0.1"],
    [" 2001:DB8::1 ", "2001:db8::1"],
  ])("normalisasi %s → %s", (ip, hasil) => expect(normalisasiIp(ip)).toBe(hasil));

  test.each([
    ["203.0.113.5", "203.0.113.5"], // IP publik internet kafe: semua perangkat di WiFi memakai IP ini
    ["192.168.1.23", "192.168.1.0/24"], // server di jaringan lokal kafe: tiap perangkat beda IP, satu jaringan /24
    ["10.0.5.9", "10.0.5.0/24"],
    ["172.20.1.4", "172.20.1.0/24"],
    ["2001:db8:1:2:a:b:c:d", "2001:db8:1:2::/64"],
    ["127.0.0.1", "127.0.0.1"],
  ])("saran jaringan dari %s → %s", (ip, hasil) => expect(saranJaringan(ip)).toBe(hasil));

  test("cocokkan IP dengan daftar jaringan", () => {
    expect(dalamJaringan("192.168.1.50", ["192.168.1.0/24"])).toBe(true);
    expect(dalamJaringan("192.168.2.1", ["192.168.1.0/24"])).toBe(false);
    expect(dalamJaringan(KAFE, [KAFE])).toBe(true);
    expect(dalamJaringan("::ffff:203.0.113.5", [KAFE])).toBe(true);
    expect(dalamJaringan("2001:db8:1:2::99", ["2001:db8:1:2::/64"])).toBe(true);
    expect(dalamJaringan("bukan-ip", [KAFE])).toBe(false);
  });

  test("validasi alamat", () => {
    expect(cekAlamat(" 192.168.1.0/24 ")).toBe("192.168.1.0/24");
    expect(cekAlamat("203.0.113.5/32")).toBe("203.0.113.5");
    expect(() => cekAlamat("wifi-kafe")).toThrow(/tidak valid/);
    expect(() => cekAlamat("1.2.3.4/33")).toThrow(/tidak valid/);
    expect(() => cekAlamat("10.0.0.0/4")).toThrow("Rentang jaringan 10.0.0.0/4 terlalu luas");
  });
});

describe("pengaturan jaringan absen (admin)", () => {
  test("bawaan: tidak dibatasi, menampilkan IP admin dan sarannya", async () => {
    const res = await dari(request(app).get("/pengaturan/absen").set(auth(admin)), KAFE);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ aktif: false, jaringan: [], ip_kamu: KAFE, saran: KAFE, ip_kamu_terdaftar: false });
  });

  test.each([
    [{ aktif: true, jaringan: [] }, "Tambahkan minimal satu jaringan kafe sebelum mengaktifkan pembatasan"],
    [{ aktif: "ya", jaringan: [] }, "Status pembatasan harus true atau false"],
    [{ aktif: false, jaringan: [{ alamat: "wifi-kafe" }] }, "Alamat jaringan wifi-kafe tidak valid. Contoh: 203.0.113.5 atau 192.168.1.0/24"],
    [{ aktif: false, jaringan: [{ alamat: KAFE }, { alamat: `${KAFE}/32` }] }, "Alamat jaringan tidak boleh ganda"],
    [{ aktif: false, jaringan: [{ alamat: KAFE, nama: "x".repeat(51) }] }, "Nama jaringan maksimal 50 karakter"],
    [{ aktif: false, jaringan: Array.from({ length: 11 }, (_, i) => ({ alamat: `203.0.113.${i + 1}` })) }, "Maksimal 10 jaringan"],
  ])("pengaturan tidak valid %#", async (body, pesan) => {
    const res = await atur(body);
    expect([res.status, res.body.message]).toEqual([400, pesan]);
  });

  test("simpan jaringan kafe dan aktifkan pembatasan", async () => {
    const res = await atur({
      aktif: true,
      jaringan: [
        { alamat: KAFE, nama: " WiFi Kosan Mantan " },
        { alamat: "192.168.1.0/24", nama: "" },
      ],
    });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      aktif: true,
      jaringan: [
        { alamat: KAFE, nama: "WiFi Kosan Mantan" },
        { alamat: "192.168.1.0/24", nama: "" },
      ],
      ip_kamu: KAFE,
      saran: KAFE,
      ip_kamu_terdaftar: true,
    });
  });

  test("hanya admin", async () => {
    expect((await request(app).get("/pengaturan/absen").set(auth(kasir))).status).toBe(403);
    expect((await request(app).put("/pengaturan/absen").set(auth(kasir)).send({ aktif: false, jaringan: [] })).status).toBe(403);
  });
});

describe("absen hanya dari jaringan kafe", () => {
  test("halaman presensi tahu apakah perangkat tersambung ke jaringan kafe", async () => {
    waktu.atur(wib("2025-04-01", "07:50:00"));
    const diKafe = await dari(request(app).get("/presensi/saya").set(auth(kasir)), KAFE);
    expect(diKafe.body.jaringan).toEqual({ dibatasi: true, sesuai: true });
    const diLuar = await dari(request(app).get("/presensi/saya").set(auth(kasir)), LUAR);
    expect(diLuar.body.jaringan).toEqual({ dibatasi: true, sesuai: false });
  });

  test("absen masuk dari luar jaringan kafe ditolak, tidak ada data tersimpan", async () => {
    const res = await absen("masuk", kasir, LUAR);
    expect([res.status, res.body.message]).toEqual([403, PESAN]);
    const [[n]] = await sequelize.query(`SELECT count(*)::int n FROM presensi WHERE tanggal = '2025-04-01'`);
    expect(n.n).toBe(0);
  });

  test("absen masuk dari WiFi kafe (IP publik atau jaringan lokal /24) diterima", async () => {
    expect((await absen("masuk", kasir, KAFE)).status).toBe(201);
    expect((await absen("masuk", staff, "192.168.1.77")).status).toBe(201);
  });

  test("absen pulang juga harus dari jaringan kafe", async () => {
    waktu.atur(wib("2025-04-01", "17:00:00"));
    const luar = await absen("pulang", kasir, LUAR);
    expect([luar.status, luar.body.message]).toEqual([403, PESAN]);
    expect((await absen("pulang", kasir, KAFE)).status).toBe(200);
  });

  test("pembatasan dimatikan: absen dari mana saja", async () => {
    await atur({ aktif: false, jaringan: [{ alamat: KAFE, nama: "WiFi Kosan Mantan" }] });
    waktu.atur(wib("2025-04-02", "07:55:00"));
    const saya = await dari(request(app).get("/presensi/saya").set(auth(kasir)), LUAR);
    expect(saya.body.jaringan).toEqual({ dibatasi: false, sesuai: false });
    expect((await absen("masuk", kasir, LUAR)).status).toBe(201);
  });
});
