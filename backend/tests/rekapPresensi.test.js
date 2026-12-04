const { app, request, tokenUntuk, auth } = require("./helpers");
const { sequelize } = require("../models");
const { hitungDenda, menitTerlambat } = require("../helpers/presensi");
const tanggalWib = require("../helpers/tanggalWib");

let admin, kasir;
const q = async (sql, replacements) => (await sequelize.query(sql, { replacements }))[0];
const bulanLalu = () => {
  const [y, m] = tanggalWib(0).split("-").map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
};

beforeAll(async () => {
  admin = await tokenUntuk("admin@kosanmantan.id");
  kasir = await tokenUntuk("andi@kosanmantan.id");
});
afterAll(() => sequelize.close());

test("data contoh: bulan lalu sampai kemarin, mengikuti jadwal shift, denda sesuai aturan", async () => {
  const rows = await q(
    `SELECT p.tanggal, p.jam_masuk, p.menit_terlambat, p.denda, p.jam_masuk_jadwal, p.di_luar_jadwal, j.jam_masuk AS jadwal, j.libur
     FROM presensi p LEFT JOIN jadwal_shift j ON j.id_karyawan = p.id_karyawan AND j.tanggal = p.tanggal`
  );
  expect(rows.length).toBeGreaterThan(20);
  for (const r of rows) {
    expect(r).toMatchObject({ libur: false, di_luar_jadwal: false, jam_masuk_jadwal: r.jadwal });
    expect(r.menit_terlambat).toBe(menitTerlambat(r.jam_masuk, r.jam_masuk_jadwal));
    expect(r.denda).toBe(hitungDenda(r.menit_terlambat));
  }
  expect(new Set(rows.map((r) => r.jam_masuk_jadwal))).toEqual(new Set(["08:00:00", "15:00:00"]));
  const ket = await q(`SELECT keterangan, count(*)::int n FROM jadwal_shift WHERE libur GROUP BY keterangan`);
  expect(new Set(ket.map((k) => k.keterangan))).toEqual(new Set(["izin", "sakit", null]));
  expect(rows.some((r) => r.menit_terlambat > 0)).toBe(true);
  expect(rows.every((r) => r.tanggal < tanggalWib(0) && r.tanggal >= `${bulanLalu()}-01`)).toBe(true);
});

test("rekap bulan: semua karyawan dengan angka yang sama dengan tabel presensi", async () => {
  const bulan = bulanLalu();
  const res = await request(app).get(`/presensi/rekap?bulan=${bulan}`).set(auth(admin));
  expect(res.status).toBe(200);
  expect(res.body).toMatchObject({ bulan, aturan: { menit_per_denda: 15, denda_per_blok: 5000 } });
  expect(res.body.karyawan).toHaveLength(5);
  const harap = await q(
    `SELECT id_karyawan, count(*)::int hadir, count(*) FILTER (WHERE menit_terlambat > 0)::int terlambat, sum(menit_terlambat)::int menit, sum(denda)::int denda
     FROM presensi WHERE to_char(tanggal,'YYYY-MM') = :bulan GROUP BY id_karyawan`, { bulan });
  for (const h of harap) {
    expect(res.body.karyawan.find((k) => k.id_karyawan === h.id_karyawan)).toMatchObject({ hadir: h.hadir, terlambat: h.terlambat, menit_terlambat: h.menit, denda: h.denda });
  }
  const d = res.body.karyawan.map((k) => k.denda);
  expect(d).toEqual([...d].sort((a, b) => b - a));
  expect(res.body.karyawan[0]).toEqual(expect.objectContaining({ nama: expect.any(String), jabatan: expect.any(String), jam_masuk_jadwal: "08:00:00" }));
});

test("bulan tanpa presensi tetap menampilkan semua karyawan dengan angka 0", async () => {
  const res = await request(app).get("/presensi/rekap?bulan=2024-01").set(auth(admin));
  expect(res.body.karyawan).toHaveLength(5);
  expect(res.body.karyawan.every((k) => k.hadir === 0 && k.denda === 0)).toBe(true);
});

test("detail harian per karyawan, urut tanggal, total cocok dengan rekap", async () => {
  const bulan = bulanLalu();
  const rekap = (await request(app).get(`/presensi/rekap?bulan=${bulan}`).set(auth(admin))).body.karyawan[0];
  const res = await request(app).get(`/presensi/rekap/${rekap.id_karyawan}?bulan=${bulan}`).set(auth(admin));
  expect(res.body.karyawan).toMatchObject({ id_karyawan: rekap.id_karyawan, nama: rekap.nama });
  const tgl = res.body.harian.map((h) => h.tanggal);
  expect(tgl).toEqual([...tgl].sort());
  const { id_karyawan, nama, jabatan, jam_masuk_jadwal, aktif, ...total } = rekap;
  expect(res.body.total).toEqual(total);
  expect(res.body.harian.filter((h) => h.status === "tidak_hadir")).toHaveLength(total.tidak_hadir);
  expect((await request(app).get(`/presensi/rekap/99999?bulan=${bulan}`).set(auth(admin))).status).toBe(404);
});

test("karyawan nonaktif atau yang kini admin tidak dihitung tidak hadir, presensi lamanya tetap tampil", async () => {
  const bulan = bulanLalu();
  const [dewi] = await q(`SELECT k.id_karyawan, u.id FROM karyawan k JOIN "Users" u ON u.id = k.id_pengguna WHERE u.email = 'dewi@kosanmantan.id'`);
  const [bolos] = await q(`SELECT id_presensi, tanggal FROM presensi WHERE id_karyawan = :k AND to_char(tanggal,'YYYY-MM') = :bulan ORDER BY tanggal DESC LIMIT 1`, { k: dewi.id_karyawan, bulan });
  const detail = async () => (await request(app).get(`/presensi/rekap/${dewi.id_karyawan}?bulan=${bulan}`).set(auth(admin))).body;
  const diRekap = async () => (await request(app).get(`/presensi/rekap?bulan=${bulan}`).set(auth(admin))).body.karyawan.find((k) => k.id_karyawan === dewi.id_karyawan);
  // Satu hari kerja Dewi dibuat tanpa presensi.
  await q(`UPDATE presensi SET tanggal = '2020-01-01' WHERE id_presensi = :id`, { id: bolos.id_presensi });
  try {
    const aktif = await detail();
    expect(aktif.harian.find((h) => h.tanggal === bolos.tanggal)).toMatchObject({ status: "tidak_hadir" });

    for (const ubah of [`"isActive" = false`, `role = 'admin'`]) {
      await q(`UPDATE "Users" SET ${ubah} WHERE id = :id`, { id: dewi.id });
      const d = await detail();
      expect(d.total.tidak_hadir).toBe(0);
      expect(d.harian.every((h) => h.id_presensi)).toBe(true);
      expect(d.total.hadir).toBe(aktif.total.hadir);
      expect(await diRekap()).toMatchObject({ hadir: aktif.total.hadir, denda: aktif.total.denda, tidak_hadir: 0 });
      // Bulan tanpa presensi: tidak muncul lagi di rekap.
      const kosong = (await request(app).get("/presensi/rekap?bulan=2024-01").set(auth(admin))).body.karyawan;
      expect(kosong.map((k) => k.id_karyawan)).not.toContain(dewi.id_karyawan);
      await q(`UPDATE "Users" SET "isActive" = true, role = 'staff_operasional' WHERE id = :id`, { id: dewi.id });
    }
  } finally {
    await q(`UPDATE "Users" SET "isActive" = true, role = 'staff_operasional' WHERE id = :id`, { id: dewi.id });
    await q(`UPDATE presensi SET tanggal = :t WHERE id_presensi = :id`, { t: bolos.tanggal, id: bolos.id_presensi });
  }
});

test("validasi dan hak akses", async () => {
  const salah = await request(app).get("/presensi/rekap?bulan=2026-13").set(auth(admin));
  expect([salah.status, salah.body.message]).toEqual([400, "Format bulan harus YYYY-MM"]);
  expect((await request(app).get("/presensi/rekap").set(auth(kasir))).status).toBe(403);
});
