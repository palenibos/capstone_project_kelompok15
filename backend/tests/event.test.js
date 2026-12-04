const { app, request, tokenUntuk, auth } = require("./helpers");
const { sequelize } = require("../models");

let admin, kasir;
const q = async (sql, replacements) => (await sequelize.query(sql, { replacements }))[0];

beforeAll(async () => {
  admin = await tokenUntuk("admin@kosanmantan.id");
  kasir = await tokenUntuk("andi@kosanmantan.id");
});

afterAll(async () => {
  await q(`DELETE FROM event WHERE nama_event LIKE 'TST %'`);
  await sequelize.close();
});

const baru = (isi, token = admin) => request(app).post("/event").set(auth(token)).send(isi);
const dasar = { nama_event: "TST Live Music", jenis_event: "Live Music", tanggal: "2025-03-14", keterangan: "Band kampus" };

describe("akses", () => {
  test("hanya admin yang boleh mengelola event", async () => {
    expect((await request(app).get("/event").set(auth(kasir))).status).toBe(403);
    expect((await baru(dasar, kasir)).status).toBe(403);
    expect((await request(app).get("/event")).status).toBe(401);
  });
});

describe("tambah event", () => {
  test("berhasil → 201, data tersimpan", async () => {
    const res = await baru(dasar);
    expect(res.status).toBe(201);
    expect(res.body.message).toBe("Event ditambahkan");
    expect(res.body.event).toMatchObject({ nama_event: "TST Live Music", jenis_event: "Live Music", tanggal: "2025-03-14", keterangan: "Band kampus" });
    const [row] = await q(`SELECT nama_event, to_char(tanggal,'YYYY-MM-DD') t FROM event WHERE id_event = :id`, { id: res.body.event.id_event });
    expect(row).toEqual({ nama_event: "TST Live Music", t: "2025-03-14" });
  });

  test("spasi dirapikan, keterangan kosong jadi null", async () => {
    const res = await baru({ ...dasar, nama_event: "  TST   Promo  Gajian ", jenis_event: "Promo", keterangan: "   " });
    expect(res.status).toBe(201);
    expect(res.body.event).toMatchObject({ nama_event: "TST Promo Gajian", keterangan: null });
  });

  test.each([
    [{ nama_event: "  " }, "Nama event wajib diisi"],
    [{ nama_event: "TST " + "x".repeat(100) }, "Nama event maksimal 100 karakter"],
    [{ jenis_event: "Konser" }, "Jenis event harus salah satu dari: Live Music, Promo, Guest Star, Hari Libur, Lainnya"],
    [{ jenis_event: undefined }, "Jenis event harus salah satu dari: Live Music, Promo, Guest Star, Hari Libur, Lainnya"],
    [{ tanggal: "14-03-2025" }, "Format tanggal harus YYYY-MM-DD"],
    [{ tanggal: "2025-02-30" }, "Format tanggal harus YYYY-MM-DD"],
    [{ keterangan: "x".repeat(501) }, "Keterangan maksimal 500 karakter"],
  ])("data tidak valid %j → 400", async (ubah, pesan) => {
    const res = await baru({ ...dasar, ...ubah });
    expect([res.status, res.body.message]).toEqual([400, pesan]);
  });
});

describe("daftar, ubah, hapus", () => {
  let id;
  beforeAll(async () => {
    id = (await baru({ ...dasar, nama_event: "TST Guest Star", jenis_event: "Guest Star", tanggal: "2025-04-02" })).body.event.id_event;
    await baru({ ...dasar, nama_event: "TST Hari Libur", jenis_event: "Hari Libur", tanggal: "2025-04-30", keterangan: null });
    await baru({ ...dasar, nama_event: "TST Awal Mei", jenis_event: "Lainnya", tanggal: "2025-05-01" });
  });

  test("filter rentang tanggal, urut per tanggal", async () => {
    const res = await request(app).get("/event").query({ mulai: "2025-04-01", selesai: "2025-04-30" }).set(auth(admin));
    expect(res.status).toBe(200);
    expect(res.body.map((e) => [e.tanggal, e.nama_event])).toEqual([
      ["2025-04-02", "TST Guest Star"],
      ["2025-04-30", "TST Hari Libur"],
    ]);
  });

  test("tanpa filter: semua event termasuk data contoh", async () => {
    const res = await request(app).get("/event").set(auth(admin));
    expect(res.body.length).toBeGreaterThanOrEqual(8 + 5);
    const t = res.body.map((e) => e.tanggal);
    expect(t).toEqual([...t].sort());
  });

  test("rentang tidak valid → 400", async () => {
    for (const query of [{ mulai: "2025-4-1" }, { mulai: "2025-05-01", selesai: "2025-04-01" }]) {
      const res = await request(app).get("/event").query(query).set(auth(admin));
      expect(res.status).toBe(400);
    }
  });

  test("ubah event", async () => {
    const res = await request(app).put(`/event/${id}`).set(auth(admin)).send({ nama_event: "TST Barista Tamu", jenis_event: "Guest Star", tanggal: "2025-04-03", keterangan: "Menu spesial" });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ message: "Event diperbarui", event: { id_event: id, nama_event: "TST Barista Tamu", tanggal: "2025-04-03", keterangan: "Menu spesial" } });
    expect((await request(app).put(`/event/${id}`).set(auth(admin)).send({ ...dasar, tanggal: "salah" })).status).toBe(400);
  });

  test("hapus event; event yang tidak ada → 404", async () => {
    const res = await request(app).delete(`/event/${id}`).set(auth(admin));
    expect([res.status, res.body.message]).toEqual([200, "Event dihapus"]);
    for (const r of [request(app).delete(`/event/${id}`), request(app).put(`/event/${id}`).send(dasar), request(app).delete("/event/abc")]) {
      const hasil = await r.set(auth(admin));
      expect([hasil.status, hasil.body.message]).toEqual([404, "Event tidak ditemukan"]);
    }
  });

  test("event yang dipakai hasil forecasting tetap bisa dihapus (forecast jadi tanpa event)", async () => {
    const { body } = await baru({ ...dasar, nama_event: "TST Dipakai Forecast", tanggal: "2025-06-01" });
    const [{ id_forecast }] = await q(
      `INSERT INTO hasil_forecasting (id_event, tanggal_prediksi, perkiraan_transaksi, perkiraan_pendapatan, dibuat_pada, "createdAt", "updatedAt")
       VALUES (:id, '2025-06-01', 100, 1000000, now(), now(), now()) RETURNING id_forecast`,
      { id: body.event.id_event }
    );
    expect((await request(app).delete(`/event/${body.event.id_event}`).set(auth(admin))).status).toBe(200);
    const [f] = await q(`SELECT id_event FROM hasil_forecasting WHERE id_forecast = :id_forecast`, { id_forecast });
    expect(f.id_event).toBeNull();
    await q(`DELETE FROM hasil_forecasting WHERE id_forecast = :id_forecast`, { id_forecast });
  });
});
