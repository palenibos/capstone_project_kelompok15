const { app, request, tokenUntuk, auth } = require("./helpers");
const { sequelize } = require("../models");
const waktu = require("../helpers/waktu");
const tanggalWib = require("../helpers/tanggalWib");

// Data contoh di Mei 2025 (di luar rentang seed), jadi semua angka bisa dihitung pasti.
// Senin 12 Mei – Minggu 18 Mei 2025 = "minggu ini"; 5–11 Mei = minggu lalu; April 2025 = bulan lalu.
let admin, kasir, A, B;
const q = async (sql, replacements) => (await sequelize.query(sql, { replacements }))[0];

// [no, waktu WIB, status, metode|null, subtotal, voucher, pbjt, total, [[menu, jumlah, harga]]]
const DATA = [
  ["L1", "2025-05-13 00:30", "selesai", "tunai", 40000, 5000, 3500, 38500, [["A", 2, 20000]]], // 12 Mei 17:30 UTC
  ["L2", "2025-05-13 09:40", "diproses", "qris", 25000, 0, 2500, 27500, [["B", 1, 25000]]],
  ["L3", "2025-05-13 09:55", "siap_diambil", "debit", 20000, 0, 2000, 22000, [["A", 1, 20000]]],
  ["L4", "2025-05-13 14:00", "menunggu_pembayaran", null, 75000, 0, 7500, 82500, [["B", 3, 25000]]],
  ["L5", "2025-05-13 15:00", "batal", null, 10000, 0, 1000, 11000, [["A", 1, 10000]]],
  ["L6", "2025-05-13 23:59", "selesai", "qris", 50000, 10000, 4000, 44000, [["B", 2, 25000]]],
  ["L7", "2025-05-12 23:30", "selesai", "tunai", 20000, 0, 2000, 22000, [["A", 1, 20000]]],
  ["L8", "2025-05-12 10:15", "selesai", "debit", 50000, 0, 5000, 55000, [["B", 2, 25000]]],
  ["L9", "2025-05-06 11:00", "selesai", "tunai", 20000, 0, 2000, 22000, [["A", 1, 20000]]],
  ["L10", "2025-05-11 20:00", "selesai", "qris", 25000, 0, 2500, 27500, [["B", 1, 25000]]],
  ["L11", "2025-05-18 12:00", "selesai", "tunai", 20000, 0, 2000, 22000, [["A", 1, 20000]]],
  ["L12", "2025-04-03 10:00", "selesai", "tunai", 30000, 0, 3000, 33000, [["A", 1, 30000]]],
  ["L13", "2025-04-30 21:00", "selesai", "debit", 50000, 0, 5000, 55000, [["B", 2, 25000]]],
  ["L14", "2025-05-31 22:00", "selesai", "qris", 20000, 0, 2000, 22000, [["A", 1, 20000]]],
  ["L15", "2025-06-01 01:00", "selesai", "tunai", 10000, 0, 1000, 11000, [["A", 1, 10000]]], // 31 Mei 18:00 UTC
];

const laporan = (query, token = admin) => request(app).get("/laporan").query(query).set(auth(token));

beforeAll(async () => {
  admin = await tokenUntuk("admin@kosanmantan.id");
  kasir = await tokenUntuk("andi@kosanmantan.id");
  [{ id: A }, { id: B }] = await q(`SELECT id FROM "Cuisines" ORDER BY id LIMIT 2`);
  const menu = { A, B };
  for (const [i, [no, jam, status, metode, subtotal, voucher, pbjt, total, item]] of DATA.entries()) {
    // id eksplisit (negatif) agar tidak memakai nomor sequence (tes seed memeriksa sequence)
    const [{ id_transaksi: id }] = await q(
      `INSERT INTO transaksi (id_transaksi, no_transaksi, tanggal_waktu, sumber_pesanan, jenis_pesanan, status_pesanan, subtotal, potongan_voucher, pajak_pbjt, total, "createdAt", "updatedAt")
       VALUES (:idt, :no, (:jam)::timestamp AT TIME ZONE 'Asia/Jakarta', 'kasir', 'dine_in', :status, :subtotal, :voucher, :pbjt, :total, now(), now())
       RETURNING id_transaksi`,
      { idt: -100 - i, no: `TST-LAP-${no}`, jam, status, subtotal, voucher, pbjt, total }
    );
    for (const [m, jumlah, harga] of item) {
      await q(
        `INSERT INTO detail_transaksi (id_transaksi, id_menu, jumlah, harga_satuan, subtotal, "createdAt", "updatedAt")
         VALUES (:id, :menu, :jumlah, :harga, :sub, now(), now())`,
        { id, menu: menu[m], jumlah, harga, sub: jumlah * harga }
      );
    }
    if (metode) {
      await q(
        `INSERT INTO pembayaran (id_transaksi, metode_pembayaran, nominal_bayar, kembalian, status_pembayaran, waktu_bayar, "createdAt", "updatedAt")
         VALUES (:id, :metode, :total, 0, 'lunas', now(), now(), now())`,
        { id, metode, total }
      );
    }
  }
});

afterEach(() => waktu.atur(null));

afterAll(async () => {
  await q(`DELETE FROM transaksi WHERE no_transaksi LIKE 'TST-LAP-%'`);
  await sequelize.close();
});

describe("akses & validasi", () => {
  test("hanya admin", async () => {
    expect((await laporan({ periode: "harian" }, kasir)).status).toBe(403);
    expect((await request(app).get("/laporan")).status).toBe(401);
  });

  test("periode tidak dikenal → 400", async () => {
    const res = await laporan({ periode: "tahunan", mulai: "2025-05-13" });
    expect([res.status, res.body.message]).toEqual([400, "Periode harus harian, mingguan, atau bulanan"]);
  });

  test("tanggal salah atau tidak ada di kalender → 400", async () => {
    for (const mulai of ["13-05-2025", "2025-02-30", "besok"]) {
      const res = await laporan({ periode: "harian", mulai });
      expect([res.status, res.body.message]).toEqual([400, "Format tanggal harus YYYY-MM-DD"]);
    }
  });

  test("periode yang belum dimulai → 400", async () => {
    waktu.atur(new Date("2025-05-13T03:00:00Z"));
    const res = await laporan({ periode: "harian", mulai: "2025-05-14" });
    expect([res.status, res.body.message]).toEqual([400, "Laporan hanya tersedia sampai hari ini"]);
    // minggu berjalan tetap boleh walau tanggal yang dipilih setelah hari ini
    expect((await laporan({ periode: "mingguan", mulai: "2025-05-14" })).status).toBe(200);
  });
});

describe("laporan harian", () => {
  test("ringkasan hanya dari transaksi yang sudah dibayar, dibanding hari sebelumnya", async () => {
    const res = await laporan({ periode: "harian", mulai: "2025-05-13" });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      periode: "harian",
      mulai: "2025-05-13",
      selesai: "2025-05-13",
      sampai: "2025-05-13",
      berjalan: false,
      pembanding: { mulai: "2025-05-12", selesai: "2025-05-12" },
    });
    expect(res.body.ringkasan).toEqual({
      pendapatan: { nilai: 132000, sebelumnya: 77000, persen: 71.4 },
      transaksi: { nilai: 4, sebelumnya: 2, persen: 100 },
      rata_rata: { nilai: 33000, sebelumnya: 38500, persen: -14.3 },
      subtotal: { nilai: 135000, sebelumnya: 70000, persen: 92.9 },
      potongan_voucher: { nilai: 15000, sebelumnya: 0, persen: null },
      pajak_pbjt: { nilai: 12000, sebelumnya: 7000, persen: 71.4 },
    });
  });

  test("pendapatan sama dengan dashboard pada tanggal yang sama", async () => {
    for (const tanggal of ["2025-05-13", tanggalWib(-1), tanggalWib(0)]) {
      const [dash, lap] = await Promise.all([request(app).get("/dashboard").query({ tanggal }).set(auth(admin)), laporan({ periode: "harian", mulai: tanggal })]);
      expect(lap.body.ringkasan.pendapatan.nilai).toBe(dash.body.ringkasan.pendapatan.nilai);
      expect(lap.body.ringkasan.transaksi.nilai).toBe(dash.body.ringkasan.transaksi.nilai);
      expect(lap.body.ringkasan.rata_rata.nilai).toBe(dash.body.ringkasan.rata_rata.nilai);
    }
  });

  test("rincian per jam WIB dengan jam yang sama kemarin", async () => {
    const { rincian } = (await laporan({ periode: "harian", mulai: "2025-05-13" })).body;
    expect(rincian.map((r) => r.jam)).toEqual(Array.from({ length: 24 }, (_, i) => i));
    const jam = Object.fromEntries(rincian.map((r) => [r.jam, r]));
    expect(jam[0]).toMatchObject({ transaksi: 1, pendapatan: 38500, sebelumnya: { transaksi: 0, pendapatan: 0 }, persen: null });
    expect(jam[9]).toMatchObject({ transaksi: 2, pendapatan: 49500 });
    expect(jam[10]).toMatchObject({ transaksi: 0, pendapatan: 0, sebelumnya: { transaksi: 1, pendapatan: 55000 }, persen: -100 });
    expect(jam[23]).toMatchObject({ transaksi: 1, pendapatan: 44000, sebelumnya: { transaksi: 1, pendapatan: 22000 }, persen: 100 });
    expect(rincian.reduce((s, r) => s + r.pendapatan, 0)).toBe(132000);
    expect(rincian.reduce((s, r) => s + r.sebelumnya.pendapatan, 0)).toBe(77000);
  });

  test("hari tanpa transaksi: semua nol, rincian kosong", async () => {
    const res = await laporan({ periode: "harian", mulai: "2025-05-25" });
    expect(res.body.ringkasan.pendapatan).toEqual({ nilai: 0, sebelumnya: 0, persen: null });
    expect(res.body.ringkasan.rata_rata.nilai).toBe(0);
    expect(res.body.rincian).toEqual([]);
    expect(res.body.menu).toEqual([]);
    expect(res.body.metode_pembayaran.map((m) => [m.metode, m.transaksi, m.pendapatan, m.porsi])).toEqual([
      ["tunai", 0, 0, 0],
      ["qris", 0, 0, 0],
      ["debit", 0, 0, 0],
    ]);
  });
});

describe("rincian metode pembayaran & menu", () => {
  test("per metode pembayaran, jumlahnya sama dengan ringkasan", async () => {
    const { metode_pembayaran } = (await laporan({ periode: "harian", mulai: "2025-05-13" })).body;
    expect(metode_pembayaran).toEqual([
      { metode: "tunai", transaksi: 1, pendapatan: 38500, porsi: 29.2 },
      { metode: "qris", transaksi: 2, pendapatan: 71500, porsi: 54.2 },
      { metode: "debit", transaksi: 1, pendapatan: 22000, porsi: 16.7 },
    ]);
  });

  test("penjualan per menu: jumlah & pendapatan, urut terlaris", async () => {
    const { menu, ringkasan } = (await laporan({ periode: "harian", mulai: "2025-05-13" })).body;
    expect(menu.map(({ id_menu, jumlah, pendapatan }) => ({ id_menu, jumlah, pendapatan }))).toEqual([
      { id_menu: B, jumlah: 3, pendapatan: 75000 },
      { id_menu: A, jumlah: 3, pendapatan: 60000 },
    ]);
    expect(menu[0]).toEqual(expect.objectContaining({ nama: expect.any(String), kategori: expect.any(String) }));
    expect(menu.reduce((s, m) => s + m.pendapatan, 0)).toBe(ringkasan.subtotal.nilai);
  });

  test("data seed: metode & menu konsisten dengan ringkasan", async () => {
    const { ringkasan, metode_pembayaran, menu } = (await laporan({ periode: "mingguan", mulai: tanggalWib(-1) })).body;
    expect(ringkasan.transaksi.nilai).toBeGreaterThan(0);
    expect(metode_pembayaran.reduce((s, m) => s + m.transaksi, 0)).toBe(ringkasan.transaksi.nilai);
    expect(metode_pembayaran.reduce((s, m) => s + m.pendapatan, 0)).toBe(ringkasan.pendapatan.nilai);
    expect(menu.reduce((s, m) => s + m.pendapatan, 0)).toBe(ringkasan.subtotal.nilai);
    for (let i = 1; i < menu.length; i++) expect(menu[i - 1].jumlah).toBeGreaterThanOrEqual(menu[i].jumlah);
  });
});

describe("laporan mingguan", () => {
  test("Senin–Minggu dari tanggal mana pun di minggu itu, per hari vs minggu lalu", async () => {
    const res = await laporan({ periode: "mingguan", mulai: "2025-05-15" });
    expect(res.body).toMatchObject({ mulai: "2025-05-12", selesai: "2025-05-18", sampai: "2025-05-18", berjalan: false, pembanding: { mulai: "2025-05-05", selesai: "2025-05-11" } });
    expect(res.body.ringkasan.pendapatan).toEqual({ nilai: 231000, sebelumnya: 49500, persen: 366.7 });
    expect(res.body.ringkasan.transaksi).toEqual({ nilai: 7, sebelumnya: 2, persen: 250 });
    const { rincian } = res.body;
    expect(rincian.map((r) => r.mulai)).toEqual(["2025-05-12", "2025-05-13", "2025-05-14", "2025-05-15", "2025-05-16", "2025-05-17", "2025-05-18"]);
    expect(rincian[0]).toMatchObject({ selesai: "2025-05-12", pendapatan: 77000, sebelumnya: { mulai: "2025-05-05", selesai: "2025-05-05", pendapatan: 0 }, persen: null });
    expect(rincian[1]).toMatchObject({ pendapatan: 132000, sebelumnya: { mulai: "2025-05-06", pendapatan: 22000 }, persen: 500 });
    expect(rincian[6]).toMatchObject({ pendapatan: 22000, sebelumnya: { mulai: "2025-05-11", pendapatan: 27500 }, persen: -20 });
  });

  test("minggu berjalan: hanya sampai hari ini, dibanding rentang yang sama minggu lalu", async () => {
    waktu.atur(new Date("2025-05-13T03:00:00Z")); // Selasa 13 Mei 10.00 WIB
    const res = await laporan({ periode: "mingguan" });
    expect(res.body).toMatchObject({ mulai: "2025-05-12", selesai: "2025-05-18", sampai: "2025-05-13", berjalan: true, pembanding: { mulai: "2025-05-05", selesai: "2025-05-06" } });
    expect(res.body.ringkasan.pendapatan).toEqual({ nilai: 209000, sebelumnya: 22000, persen: 850 });
    expect(res.body.rincian.map((r) => r.mulai)).toEqual(["2025-05-12", "2025-05-13"]);
  });
});

describe("laporan bulanan", () => {
  test("sebulan penuh per minggu (1–7, 8–14, …) vs bulan lalu; batas bulan memakai WIB", async () => {
    const res = await laporan({ periode: "bulanan", mulai: "2025-05-20" });
    expect(res.body).toMatchObject({ mulai: "2025-05-01", selesai: "2025-05-31", berjalan: false, pembanding: { mulai: "2025-04-01", selesai: "2025-04-30" } });
    expect(res.body.ringkasan.pendapatan).toEqual({ nilai: 302500, sebelumnya: 88000, persen: 243.8 });
    expect(res.body.ringkasan.transaksi).toEqual({ nilai: 10, sebelumnya: 2, persen: 400 });
    const r = res.body.rincian;
    expect(r.map((x) => [x.mulai, x.selesai, x.pendapatan, x.sebelumnya && x.sebelumnya.pendapatan])).toEqual([
      ["2025-05-01", "2025-05-07", 22000, 33000],
      ["2025-05-08", "2025-05-14", 236500, 0],
      ["2025-05-15", "2025-05-21", 22000, 0],
      ["2025-05-22", "2025-05-28", 0, 0],
      ["2025-05-29", "2025-05-31", 22000, 55000],
    ]);
    expect(r[4].sebelumnya).toMatchObject({ mulai: "2025-04-29", selesai: "2025-04-30" });
    expect(r[0].persen).toBe(-33.3);
  });

  test("bulan pendek: minggu terakhir mencakup sisa hari bulan pembanding", async () => {
    const res = await laporan({ periode: "bulanan", mulai: "2025-06-10" }); // Juni (30 hari) vs Mei (31 hari)
    const r = res.body.rincian;
    expect(r.map((x) => [x.mulai, x.selesai])).toEqual([
      ["2025-06-01", "2025-06-07"],
      ["2025-06-08", "2025-06-14"],
      ["2025-06-15", "2025-06-21"],
      ["2025-06-22", "2025-06-28"],
      ["2025-06-29", "2025-06-30"],
    ]);
    expect(r[4].sebelumnya).toMatchObject({ mulai: "2025-05-29", selesai: "2025-05-31", pendapatan: 22000 });
    expect(r.reduce((s, x) => s + x.sebelumnya.pendapatan, 0)).toBe(res.body.ringkasan.pendapatan.sebelumnya);
    expect(res.body.ringkasan.pendapatan.nilai).toBe(11000); // transaksi 1 Juni 01.00 WIB masuk Juni
  });

  test("bulan berjalan dibanding tanggal yang sama bulan lalu", async () => {
    waktu.atur(new Date("2025-05-13T03:00:00Z"));
    const res = await laporan({ periode: "bulanan", mulai: "2025-05-01" });
    expect(res.body).toMatchObject({ sampai: "2025-05-13", berjalan: true, pembanding: { mulai: "2025-04-01", selesai: "2025-04-13" } });
    expect(res.body.ringkasan.pendapatan).toEqual({ nilai: 258500, sebelumnya: 33000, persen: 683.3 });
    expect(res.body.rincian.map((x) => [x.mulai, x.selesai, x.sebelumnya.selesai])).toEqual([
      ["2025-05-01", "2025-05-07", "2025-04-07"],
      ["2025-05-08", "2025-05-13", "2025-04-13"],
    ]);
  });
});
