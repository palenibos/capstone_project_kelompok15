const { app, request, tokenUntuk, auth } = require("./helpers");
const { sequelize } = require("../models");
const tanggalWib = require("../helpers/tanggalWib");

let admin, kasir;
const q = async (sql, replacements) => (await sequelize.query(sql, { replacements }))[0];
const DIBAYAR = `status_pesanan IN ('diproses','siap_diambil','selesai')`;
const TGL = `(tanggal_waktu AT TIME ZONE 'Asia/Jakarta')::date`;

beforeAll(async () => {
  admin = await tokenUntuk("admin@kosanmantan.id");
  kasir = await tokenUntuk("andi@kosanmantan.id");
});

afterAll(async () => {
  await q(`DELETE FROM forecast_bahan`);
  await q(`DELETE FROM hasil_forecasting`);
  await q(`DELETE FROM prediksi_menu`);
  await q(`DELETE FROM evaluasi_model`);
  await sequelize.close();
});

test("hanya admin yang boleh melihat dashboard", async () => {
  expect((await request(app).get("/dashboard").set(auth(kasir))).status).toBe(403);
});

test("format tanggal salah → 400", async () => {
  const res = await request(app).get("/dashboard?tanggal=23-11-2026").set(auth(admin));
  expect([res.status, res.body.message]).toEqual([400, "Format tanggal harus YYYY-MM-DD"]);
});

test("ringkasan hari ini hanya menghitung transaksi yang sudah dibayar", async () => {
  const kemarin = tanggalWib(-1);
  const res = await request(app).get(`/dashboard?tanggal=${kemarin}`).set(auth(admin));
  expect(res.status).toBe(200);
  const [[harap]] = [await q(`SELECT coalesce(sum(total),0)::int AS p, count(*)::int AS n FROM transaksi WHERE ${DIBAYAR} AND ${TGL} = :t`, { t: kemarin })];
  const [[sebelum]] = [await q(`SELECT coalesce(sum(total),0)::int AS p, count(*)::int AS n FROM transaksi WHERE ${DIBAYAR} AND ${TGL} = :t`, { t: tanggalWib(-2) })];
  expect(harap.n).toBeGreaterThan(0);
  expect(res.body.ringkasan.pendapatan).toMatchObject({ nilai: harap.p, kemarin: sebelum.p });
  expect(res.body.ringkasan.transaksi).toMatchObject({ nilai: harap.n, kemarin: sebelum.n });
  expect(res.body.ringkasan.rata_rata.nilai).toBe(Math.round(harap.p / harap.n));
  expect(res.body.ringkasan.pendapatan.persen).toBeCloseTo(((harap.p - sebelum.p) / sebelum.p) * 100, 1);

  // Pesanan menunggu pembayaran dibuat beberapa menit sebelum seed dijalankan; tanggalnya diambil dari
  // data (bukan jam sekarang) agar tes tidak gagal bila seed berjalan tepat setelah tengah malam.
  const [[pending]] = [await q(`SELECT to_char(max(${TGL}), 'YYYY-MM-DD') AS tgl FROM transaksi WHERE status_pesanan='menunggu_pembayaran'`)];
  expect(pending.tgl).not.toBeNull();
  const hari = (await request(app).get(`/dashboard?tanggal=${pending.tgl}`).set(auth(admin))).body;
  const [[hitung]] = [await q(`SELECT count(*) FILTER (WHERE ${DIBAYAR})::int AS dibayar, count(*)::int AS semua FROM transaksi WHERE ${TGL} = :t`, { t: pending.tgl })];
  expect(hari.ringkasan.transaksi.nilai).toBe(hitung.dibayar);
  expect(hitung.semua).toBeGreaterThan(hitung.dibayar);
});

test("penjualan 7 hari terakhir dengan penanda akhir pekan", async () => {
  const t = tanggalWib(-1);
  const res = await request(app).get(`/dashboard?tanggal=${t}`).set(auth(admin));
  const tujuh = res.body.penjualan_7_hari;
  expect(tujuh).toHaveLength(7);
  expect(tujuh[6].tanggal).toBe(t);
  expect(tujuh[0].tanggal).toBe(tanggalWib(-7));
  for (const h of tujuh) {
    const hariKe = new Date(h.tanggal + "T00:00:00Z").getUTCDay();
    expect(h.akhir_pekan).toBe(hariKe === 0 || hariKe === 6);
  }
  expect(tujuh[6].pendapatan).toBe(res.body.ringkasan.pendapatan.nilai);
});

test("5 menu terlaris bulan berjalan, urut dari terbanyak", async () => {
  // Memakai kemarin (sudah lengkap) agar tes tidak bergantung jam: pagi tanggal 1 belum ada penjualan bulan ini.
  const t = tanggalWib(-1);
  const res = await request(app).get(`/dashboard?tanggal=${t}`).set(auth(admin));
  const m = res.body.menu_terlaris;
  const harap = await q(
    `SELECT c.name, sum(d.jumlah)::int AS terjual FROM detail_transaksi d
     JOIN transaksi t ON t.id_transaksi = d.id_transaksi JOIN "Cuisines" c ON c.id = d.id_menu
     WHERE ${DIBAYAR} AND ${TGL} BETWEEN :awal AND :t GROUP BY c.id ORDER BY terjual DESC, c.id LIMIT 5`,
    { awal: `${t.slice(0, 8)}01`, t }
  );
  expect(harap.length).toBeGreaterThan(0);
  expect(m.map((x) => [x.name, x.terjual])).toEqual(harap.map((h) => [h.name, h.terjual]));
  for (let i = 1; i < m.length; i++) expect(m[i - 1].terjual).toBeGreaterThanOrEqual(m[i].terjual);
  expect(m[0].pendapatan).toBeGreaterThan(0);
});

test("tanggal yang tidak ada di kalender → 400", async () => {
  const res = await request(app).get("/dashboard?tanggal=2026-02-30").set(auth(admin));
  expect([res.status, res.body.message]).toEqual([400, "Format tanggal harus YYYY-MM-DD"]);
});

test("tanpa data analitik: prediksi, forecasting, kebutuhan bahan kosong", async () => {
  const res = await request(app).get("/dashboard").set(auth(admin));
  expect(res.body.prediksi_menu).toEqual({ diperbarui: null, items: [] });
  expect(res.body.forecasting).toEqual([]);
  expect(res.body.kebutuhan_bahan).toEqual([]);
  expect(res.body.evaluasi_model).toEqual({ diperbarui: null, items: [] });
});

test("rekap presensi & denda bulan ini sesuai tabel presensi", async () => {
  const res = await request(app).get("/dashboard").set(auth(admin));
  const bulan = tanggalWib(0).slice(0, 7);
  const [[harap]] = [await q(`SELECT count(DISTINCT id_karyawan)::int n, coalesce(sum(denda),0)::int denda FROM presensi WHERE to_char(tanggal,'YYYY-MM') = :b AND tanggal <= :t`, { b: bulan, t: tanggalWib(0) })];
  expect(res.body.rekap_presensi).toHaveLength(harap.n);
  expect(res.body.ringkasan.denda_bulan_ini).toBe(harap.denda);
});

test("bila ada hasil analitik, dashboard menampilkannya mulai hari ini", async () => {
  const hariIni = tanggalWib(0);
  const [[ev]] = [await q(`SELECT id_event, nama_event, to_char(tanggal,'YYYY-MM-DD') tgl FROM event WHERE tanggal > now() ORDER BY tanggal LIMIT 1`)];
  await q(`INSERT INTO prediksi_menu(id_menu, periode_mulai, periode_selesai, perkiraan_porsi, dibuat_pada, "createdAt", "updatedAt")
           SELECT id, :a, :b, 100 + id, now(), now(), now() FROM "Cuisines"`, { a: hariIni, b: tanggalWib(6) });
  await q(`INSERT INTO hasil_forecasting(id_event, tanggal_prediksi, perkiraan_transaksi, perkiraan_pendapatan, dibuat_pada, "createdAt", "updatedAt")
           SELECT CASE WHEN g::date = :ev THEN :idev END, g::date, 120, 4000000, now(), now(), now()
           FROM generate_series(:awal::date - 1, :awal::date + 30, '1 day') g`, { awal: hariIni, ev: ev.tgl, idev: ev.id_event });
  await q(`INSERT INTO forecast_bahan(id_forecast, id_bahan, perkiraan_kebutuhan, "createdAt", "updatedAt")
           SELECT f.id_forecast, b.id_bahan, CASE WHEN b.nama_bahan = 'Sirup Hazelnut' THEN 100.25 ELSE 100 END, now(), now() FROM hasil_forecasting f CROSS JOIN bahan_baku b WHERE b.nama_bahan IN ('Susu Segar','Sirup Hazelnut')`);

  const res = await request(app).get("/dashboard").set(auth(admin));
  expect(res.body.prediksi_menu.items).toHaveLength(5);
  expect(res.body.prediksi_menu.items[0].perkiraan_porsi).toBe(112);
  expect(res.body.prediksi_menu.diperbarui).not.toBeNull();
  // Baris kemarin dan hari ke-31 dibuang: 30 hari mulai hari ini.
  expect(res.body.forecasting).toHaveLength(30);
  expect([res.body.forecasting[0].tanggal, res.body.forecasting.at(-1).tanggal]).toEqual([hariIni, tanggalWib(29)]);
  expect(res.body.forecasting.find((f) => f.tanggal === ev.tgl)?.event).toBe(ev.nama_event);
  const hazelnut = res.body.kebutuhan_bahan.find((b) => b.nama_bahan === "Sirup Hazelnut");
  // 7 hari × 100,25 ml = 701,75 -> dibulatkan ke atas menjadi 702 (tidak menampilkan pecahan pcs/gram)
  expect(hazelnut).toMatchObject({ kebutuhan: 702, stok_saat_ini: 400, status: "restok" });
  const susu = res.body.kebutuhan_bahan.find((b) => b.nama_bahan === "Susu Segar");
  expect(susu.status).toBe("cukup");
});

test("evaluasi model terbaru (MAE, RMSE, MAPE, MAPE pembanding) ikut tampil di dashboard", async () => {
  const sisip = (waktu, model, mae, mape, pembanding = null) =>
    q(`INSERT INTO evaluasi_model(model, algoritma, mae, rmse, mape, mape_pembanding, jumlah_latih, jumlah_uji, data_mulai, data_selesai, dibuat_pada, "createdAt", "updatedAt")
       VALUES (:model, 'Random Forest', :mae, :mae * 1.3, :mape, :pembanding, 72, 18, '2026-09-01', '2026-11-30', :waktu, now(), now())`, { waktu, model, mae, mape, pembanding });
  await sisip("2026-12-01T16:30:00Z", "forecast_transaksi", 99, 50, 60);
  await sisip("2026-12-02T16:30:00Z", "prediksi_menu", 2.5, null, null);
  await sisip("2026-12-02T16:30:00Z", "forecast_transaksi", 9.25, 7.4, 14.33);
  const { evaluasi_model } = (await request(app).get("/dashboard").set(auth(admin))).body;
  expect(new Date(evaluasi_model.diperbarui).toISOString()).toBe("2026-12-02T16:30:00.000Z");
  expect(evaluasi_model.items).toEqual([
    { model: "prediksi_menu", algoritma: "Random Forest", mae: 2.5, rmse: 3.25, mape: null, mape_pembanding: null, jumlah_latih: 72, jumlah_uji: 18, data_mulai: "2026-09-01", data_selesai: "2026-11-30" },
    { model: "forecast_transaksi", algoritma: "Random Forest", mae: 9.25, rmse: 12.03, mape: 7.4, mape_pembanding: 14.33, jumlah_latih: 72, jumlah_uji: 18, data_mulai: "2026-09-01", data_selesai: "2026-11-30" },
  ]);
});
