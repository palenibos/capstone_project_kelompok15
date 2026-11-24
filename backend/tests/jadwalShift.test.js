const { app, request, tokenUntuk, auth } = require("./helpers");
const { sequelize } = require("../models");
const waktu = require("../helpers/waktu");

let admin, kasir, staff, kasir2, idAndi, idBudi, idCitra;
const q = async (sql, r) => (await sequelize.query(sql, { replacements: r }))[0];
const wib = (t, j) => new Date(`${t}T${j}+07:00`);
const simpan = (items) => request(app).put("/presensi/jadwal").set(auth(admin)).send({ items });

beforeAll(async () => {
  [admin, kasir, staff, kasir2] = await Promise.all(
    ["admin@kosanmantan.id", "andi@kosanmantan.id", "budi@kosanmantan.id", "citra@kosanmantan.id"].map((e) => tokenUntuk(e))
  );
  const k = await q(`SELECT k.id_karyawan, u.email FROM karyawan k JOIN "Users" u ON u.id=k.id_pengguna`);
  idAndi = k.find((x) => x.email === "andi@kosanmantan.id").id_karyawan;
  idBudi = k.find((x) => x.email === "budi@kosanmantan.id").id_karyawan;
  idCitra = k.find((x) => x.email === "citra@kosanmantan.id").id_karyawan;
});

afterAll(async () => {
  waktu.atur(null);
  await q(`DELETE FROM presensi WHERE tanggal BETWEEN '2025-03-01' AND '2025-03-31'`);
  await q(`DELETE FROM jadwal_shift WHERE tanggal BETWEEN '2025-03-01' AND '2025-03-31'`);
  await sequelize.close();
});

describe("atur jadwal shift (admin)", () => {
  test("simpan jam masuk & libur, lalu ambil per minggu (Senin–Minggu)", async () => {
    const res = await simpan([
      { id_karyawan: idAndi, tanggal: "2025-03-03", jam_masuk: "15:00" },
      { id_karyawan: idAndi, tanggal: "2025-03-04", libur: true },
      { id_karyawan: idBudi, tanggal: "2025-03-03", jam_masuk: "08:30" },
    ]);
    expect(res.status).toBe(200);
    const minggu = await request(app).get("/presensi/jadwal?mulai=2025-03-05").set(auth(admin));
    expect(minggu.body.hari).toEqual(["2025-03-03", "2025-03-04", "2025-03-05", "2025-03-06", "2025-03-07", "2025-03-08", "2025-03-09"]);
    expect(minggu.body.karyawan.length).toBe(5);
    expect(minggu.body.jadwal).toEqual(expect.arrayContaining([
      { id_karyawan: idAndi, tanggal: "2025-03-03", jam_masuk: "15:00:00", libur: false },
      { id_karyawan: idAndi, tanggal: "2025-03-04", jam_masuk: null, libur: true },
    ]));
  });

  test("sel dikosongkan menghapus jadwal hari itu (kembali ke jam default)", async () => {
    await simpan([{ id_karyawan: idBudi, tanggal: "2025-03-03", jam_masuk: null, libur: false }]);
    const minggu = await request(app).get("/presensi/jadwal?mulai=2025-03-03").set(auth(admin));
    expect(minggu.body.jadwal.find((j) => j.id_karyawan === idBudi && j.tanggal === "2025-03-03")).toBeUndefined();
  });

  test.each([
    [[{ id_karyawan: 1, tanggal: "03-03-2025", jam_masuk: "08:00" }], "Format tanggal harus YYYY-MM-DD"],
    [[{ id_karyawan: 1, tanggal: "2025-03-03", jam_masuk: "25:00" }], "Format jam harus HH:MM"],
    [[{ id_karyawan: 99999, tanggal: "2025-03-03", jam_masuk: "08:00" }], "Karyawan tidak ditemukan"],
    [[], "Tidak ada jadwal yang disimpan"],
  ])("jadwal tidak valid %p → 400", async (items, pesan) => {
    const res = await simpan(items);
    expect([res.status, res.body.message]).toEqual([400, pesan]);
  });

  test("tanggal minggu tidak valid → 400", async () => {
    const res = await request(app).get("/presensi/jadwal?mulai=2025-02-30").set(auth(admin));
    expect([res.status, res.body.message]).toEqual([400, "Format tanggal harus YYYY-MM-DD"]);
  });

  test("hanya admin", async () => {
    expect((await request(app).get("/presensi/jadwal").set(auth(kasir))).status).toBe(403);
  });
});

describe("absen mengikuti jadwal hari itu", () => {
  test("shift sore 15.00: absen 14.55 tepat waktu", async () => {
    waktu.atur(wib("2025-03-03", "14:55:00"));
    const saya = await request(app).get("/presensi/saya?bulan=2025-03").set(auth(kasir));
    expect(saya.body).toMatchObject({ jadwal: "15:00:00", libur_hari_ini: false });
    expect(saya.body.jadwal_mendatang.slice(0, 3)).toEqual([
      { tanggal: "2025-03-03", jam_masuk: "15:00:00", libur: false },
      { tanggal: "2025-03-04", jam_masuk: null, libur: true },
      { tanggal: "2025-03-05", jam_masuk: "08:00:00", libur: false },
    ]);
    expect(saya.body.jadwal_mendatang).toHaveLength(7);
    const res = await request(app).post("/presensi/masuk").set(auth(kasir));
    expect(res.body).toMatchObject({ jam_masuk_jadwal: "15:00:00", menit_terlambat: 0, denda: 0, di_luar_jadwal: false });
  });

  test("tanpa jadwal: pakai jam default karyawan (08.00)", async () => {
    waktu.atur(wib("2025-03-03", "08:20:00"));
    const res = await request(app).post("/presensi/masuk").set(auth(staff));
    expect(res.body).toMatchObject({ jam_masuk_jadwal: "08:00:00", menit_terlambat: 20, denda: 10000 });
  });

  test("hari libur tetap bisa absen, tanpa denda, ditandai di luar jadwal", async () => {
    waktu.atur(wib("2025-03-04", "11:00:00"));
    const saya = await request(app).get("/presensi/saya?bulan=2025-03").set(auth(kasir));
    expect(saya.body).toMatchObject({ jadwal: null, libur_hari_ini: true });
    const res = await request(app).post("/presensi/masuk").set(auth(kasir));
    expect(res.body).toMatchObject({ jam_masuk_jadwal: null, menit_terlambat: 0, denda: 0, di_luar_jadwal: true });
  });
});

describe("jadwal diubah setelah karyawan absen", () => {
  test("denda hari itu dihitung ulang mengikuti jadwal baru", async () => {
    waktu.atur(wib("2025-03-06", "15:02:00"));
    const awal = await request(app).post("/presensi/masuk").set(auth(kasir2));
    expect(awal.body).toMatchObject({ jam_masuk_jadwal: "08:00:00", menit_terlambat: 422, denda: 145000 });

    const sore = await simpan([{ id_karyawan: idCitra, tanggal: "2025-03-06", jam_masuk: "15:00" }]);
    expect(sore.body).toMatchObject({ disimpan: 1, presensi_dihitung_ulang: 1 });
    let hari = (await request(app).get("/presensi/saya?bulan=2025-03").set(auth(kasir2))).body.hari_ini;
    expect(hari).toMatchObject({ jam_masuk: "15:02:00", jam_masuk_jadwal: "15:00:00", menit_terlambat: 2, denda: 5000 });

    await simpan([{ id_karyawan: idCitra, tanggal: "2025-03-06", libur: true }]);
    hari = (await request(app).get("/presensi/saya?bulan=2025-03").set(auth(kasir2))).body.hari_ini;
    expect(hari).toMatchObject({ jam_masuk_jadwal: null, di_luar_jadwal: true, menit_terlambat: 0, denda: 0 });

    const sama = await simpan([{ id_karyawan: idCitra, tanggal: "2025-03-06", libur: true }]);
    expect(sama.body.presensi_dihitung_ulang).toBe(0);
  });
});

describe("rekap: tidak hadir & di luar jadwal", () => {
  test("hari kerja tanpa absen = tidak hadir; hari libur tidak dihitung", async () => {
    // Dihitung sejak absen pertama (3 Mar) sampai kemarin (9 Mar) = 7 hari.
    // Budi hadir 3 Mar saja → 6 tidak hadir. Andi hadir 3 Mar, libur tapi absen 4 Mar → 5 tidak hadir.
    waktu.atur(wib("2025-03-10", "09:00:00"));
    const res = await request(app).get("/presensi/rekap?bulan=2025-03").set(auth(admin));
    const andi = res.body.karyawan.find((k) => k.id_karyawan === idAndi);
    const budi = res.body.karyawan.find((k) => k.id_karyawan === idBudi);
    expect(andi).toMatchObject({ hadir: 2, di_luar_jadwal: 1, tidak_hadir: 5 });
    expect(budi).toMatchObject({ hadir: 1, di_luar_jadwal: 0, tidak_hadir: 6 });
    const detail = (await request(app).get(`/presensi/rekap/${idAndi}?bulan=2025-03`).set(auth(admin))).body;
    expect(detail.harian.map((h) => h.tanggal)).toEqual(["2025-03-03", "2025-03-04", "2025-03-05", "2025-03-06", "2025-03-07", "2025-03-08", "2025-03-09"]);
    expect(detail.harian[0]).toMatchObject({ status: "hadir", jam_masuk_jadwal: "15:00:00" });
    expect(detail.harian[1]).toMatchObject({ status: "di_luar_jadwal", denda: 0 });
    expect(detail.harian[2]).toMatchObject({ status: "tidak_hadir", jam_masuk: null, jam_masuk_jadwal: "08:00:00" });
    expect(detail.total).toMatchObject({ hadir: 2, di_luar_jadwal: 1, tidak_hadir: 5 });
  });

  test("hari libur tanpa absen tampil sebagai libur, bukan tidak hadir", async () => {
    await simpan([{ id_karyawan: idBudi, tanggal: "2025-03-05", libur: true }]);
    const detail = (await request(app).get(`/presensi/rekap/${idBudi}?bulan=2025-03`).set(auth(admin))).body;
    expect(detail.harian.find((h) => h.tanggal === "2025-03-05")).toMatchObject({ status: "libur", jam_masuk_jadwal: null });
    expect(detail.total.tidak_hadir).toBe(5);
  });

  test("hari ini belum dihitung tidak hadir", async () => {
    waktu.atur(wib("2025-03-07", "20:00:00"));
    const detail = (await request(app).get(`/presensi/rekap/${idBudi}?bulan=2025-03`).set(auth(admin))).body;
    expect(detail.harian.map((h) => h.tanggal)).toEqual(["2025-03-03", "2025-03-04", "2025-03-05", "2025-03-06"]);
  });
});
