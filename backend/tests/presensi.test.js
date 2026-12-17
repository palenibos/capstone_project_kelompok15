const { app, request, tokenUntuk, auth } = require("./helpers");
const { sequelize } = require("../models");
const waktu = require("../helpers/waktu");
const { hitungDenda, menitTerlambat } = require("../helpers/presensi");

let kasir, staff, admin, customer;
const wib = (tanggal, jam) => new Date(`${tanggal}T${jam}+07:00`);
const masuk = (token) => request(app).post("/presensi/masuk").set(auth(token));
const pulang = (token) => request(app).post("/presensi/pulang").set(auth(token));

beforeAll(async () => {
  [kasir, staff, admin, customer] = await Promise.all(["andi@kosanmantan.id", "budi@kosanmantan.id", "admin@kosanmantan.id", "rizky@gmail.com"].map((e) => tokenUntuk(e)));
});

afterAll(async () => {
  waktu.atur(null);
  await sequelize.query(`DELETE FROM presensi WHERE tanggal < '2025-12-31'`);
  await sequelize.close();
});

describe("aturan denda", () => {
  test.each([[0, 0], [1, 5000], [15, 5000], [16, 10000], [30, 10000], [61, 25000]])("terlambat %i menit → Rp%i", (menit, denda) => {
    expect(hitungDenda(menit)).toBe(denda);
  });

  test.each([["07:40:00", 0], ["08:00:00", 0], ["08:00:59", 0], ["08:01:00", 1], ["09:30:20", 90]])("masuk %s (jadwal 08:00) → %i menit", (jam, menit) => {
    expect(menitTerlambat(jam, "08:00:00")).toBe(menit);
  });
});

describe("absen masuk & pulang", () => {
  test("masuk terlambat 16 menit: jam dari server, denda Rp10.000", async () => {
    waktu.atur(wib("2025-01-06", "08:16:30"));
    const res = await masuk(kasir).send({ jam_masuk: "07:00:00" });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ tanggal: "2025-01-06", jam_masuk: "08:16:30", jam_pulang: null, menit_terlambat: 16, denda: 10000 });
  });

  test("absen masuk kedua di hari yang sama ditolak", async () => {
    const res = await masuk(kasir);
    expect([res.status, res.body.message]).toEqual([400, "Kamu sudah absen masuk hari ini"]);
  });

  test("pulang sebelum masuk ditolak", async () => {
    const res = await pulang(staff);
    expect([res.status, res.body.message]).toEqual([400, "Absen masuk dulu sebelum absen pulang"]);
  });

  test("pulang tercatat sekali", async () => {
    waktu.atur(wib("2025-01-06", "17:05:00"));
    const res = await pulang(kasir);
    expect([res.status, res.body.jam_pulang]).toEqual([200, "17:05:00"]);
    const lagi = await pulang(kasir);
    expect([lagi.status, lagi.body.message]).toEqual([400, "Kamu sudah absen pulang hari ini"]);
  });

  test("shift malam: absen pulang setelah pukul 00.00 menutup presensi kemarin", async () => {
    const citra = await tokenUntuk("citra@kosanmantan.id");
    waktu.atur(wib("2025-01-08", "15:02:00"));
    expect((await masuk(citra)).status).toBe(201);
    waktu.atur(wib("2025-01-09", "00:20:00"));
    const saya = await request(app).get("/presensi/saya").set(auth(citra));
    expect(saya.body.hari_ini).toMatchObject({ tanggal: "2025-01-08", jam_pulang: null });
    const res = await pulang(citra);
    expect([res.status, res.body.tanggal, res.body.jam_pulang]).toEqual([200, "2025-01-08", "00:20:00"]);
    const lagi = await pulang(citra);
    expect([lagi.status, lagi.body.message]).toEqual([400, "Absen masuk dulu sebelum absen pulang"]);
  });

  test("setelah pukul 06.00, presensi kemarin yang belum ditutup tidak lagi bisa dipulangkan", async () => {
    const citra = await tokenUntuk("citra@kosanmantan.id");
    waktu.atur(wib("2025-01-10", "15:00:00"));
    expect((await masuk(citra)).status).toBe(201);
    waktu.atur(wib("2025-01-11", "06:00:00"));
    const res = await pulang(citra);
    expect([res.status, res.body.message]).toEqual([400, "Absen masuk dulu sebelum absen pulang"]);
    expect((await request(app).get("/presensi/saya").set(auth(citra))).body.hari_ini).toBeNull();
  });

  test("masuk pukul 00.30 WIB tercatat di tanggal WIB, bukan tanggal UTC", async () => {
    waktu.atur(wib("2025-01-07", "00:30:00"));
    const res = await masuk(staff);
    expect(res.body).toMatchObject({ tanggal: "2025-01-07", menit_terlambat: 0, denda: 0 });
  });

  test("datang lebih awal tidak terlambat", async () => {
    waktu.atur(wib("2025-01-08", "07:40:00"));
    expect((await masuk(staff)).body).toMatchObject({ menit_terlambat: 0, denda: 0 });
  });

  test("admin dan customer tidak bisa absen", async () => {
    expect((await masuk(admin)).status).toBe(403);
    expect((await masuk(customer)).status).toBe(403);
  });
});

test("GET /presensi/saya: jadwal, status hari ini, riwayat dan total denda bulan itu", async () => {
  waktu.atur(wib("2025-01-06", "18:00:00"));
  const res = await request(app).get("/presensi/saya?bulan=2025-01").set(auth(kasir));
  expect(res.status).toBe(200);
  expect(res.body).toMatchObject({
    aturan: { menit_per_denda: 15, denda_per_blok: 5000 },
    jadwal: "08:00:00",
    hari_ini: { tanggal: "2025-01-06", jam_masuk: "08:16:30", jam_pulang: "17:05:00" },
    total_denda: 10000,
    total_terlambat: 1,
  });
  expect(res.body.riwayat).toHaveLength(1);
  const salah = await request(app).get("/presensi/saya?bulan=2025-1").set(auth(kasir));
  expect([salah.status, salah.body.message]).toEqual([400, "Format bulan harus YYYY-MM"]);
});

describe("review: waktu server & akun yang tidak boleh absen", () => {
  test("GET /presensi/saya menyertakan waktu server untuk jam di halaman", async () => {
    waktu.atur(wib("2025-01-06", "18:00:00"));
    const res = await request(app).get("/presensi/saya?bulan=2025-01").set(auth(kasir));
    expect(res.body.waktu_server).toBe(wib("2025-01-06", "18:00:00").toISOString());
  });

  test("akun karyawan nonaktif tidak bisa absen (401)", async () => {
    const token = await tokenUntuk("dewi@kosanmantan.id");
    await sequelize.query(`UPDATE "Users" SET "isActive"=false WHERE email='dewi@kosanmantan.id'`);
    const res = await masuk(token);
    await sequelize.query(`UPDATE "Users" SET "isActive"=true WHERE email='dewi@kosanmantan.id'`);
    expect([res.status, res.body.message]).toEqual([401, "Akun dinonaktifkan"]);
  });

  test("karyawan yang dijadikan admin tidak bisa absen (403)", async () => {
    const token = await tokenUntuk("eko@kosanmantan.id");
    await sequelize.query(`UPDATE "Users" SET role='admin' WHERE email='eko@kosanmantan.id'`);
    const res = await masuk(token);
    await sequelize.query(`UPDATE "Users" SET role='staff_operasional' WHERE email='eko@kosanmantan.id'`);
    expect(res.status).toBe(403);
  });
});
