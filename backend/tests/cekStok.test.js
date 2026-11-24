const { app, request, tokenUntuk, auth } = require("./helpers");
const { sequelize } = require("../models");

let customer, kasir, awal;
const q = async (sql, replacements) => (await sequelize.query(sql, { replacements }))[0];
const idMenu = async (nama) => (await q(`SELECT id FROM "Cuisines" WHERE name=:nama`, { nama }))[0].id;
const setStok = (nama, nilai) => q(`UPDATE bahan_baku SET stok_saat_ini=:nilai WHERE nama_bahan=:nama`, { nama, nilai });
const pesan = async (items) =>
  request(app).post("/pesanan").set(auth(customer)).send({ jenis_pesanan: "dine_in", items: await Promise.all(items.map(async ([n, j]) => ({ id_menu: await idMenu(n), jumlah: j }))) });

beforeAll(async () => {
  customer = await tokenUntuk("rizky@gmail.com");
  kasir = await tokenUntuk("andi@kosanmantan.id");
  awal = {
    maxId: (await q(`SELECT max(id_transaksi) m FROM transaksi`))[0].m,
    maxRiwayat: (await q(`SELECT max(id_riwayat_stok) m FROM riwayat_stok`))[0].m,
    bahan: await q(`SELECT id_bahan, stok_saat_ini FROM bahan_baku`),
  };
});

afterEach(async () => {
  for (const b of awal.bahan) await q(`UPDATE bahan_baku SET stok_saat_ini=:s WHERE id_bahan=:id`, { s: b.stok_saat_ini, id: b.id_bahan });
});

afterAll(async () => {
  await q(`DELETE FROM riwayat_stok WHERE id_riwayat_stok > :m`, { m: awal.maxRiwayat });
  await q(`DELETE FROM pembayaran WHERE id_transaksi > :m`, { m: awal.maxId });
  await q(`DELETE FROM detail_transaksi WHERE id_transaksi > :m`, { m: awal.maxId });
  await q(`DELETE FROM transaksi WHERE id_transaksi > :m`, { m: awal.maxId });
  await q(`SELECT setval(pg_get_serial_sequence('transaksi','id_transaksi'), :m)`, { m: awal.maxId });
  await q(`UPDATE "Cuisines" SET "isAvailable"=true`);
  await sequelize.close();
});

test("GET /menu menyertakan sisa porsi berdasarkan stok bahan", async () => {
  await setStok("Croissant Beku", 3);
  const menu = (await request(app).get("/menu")).body;
  expect(menu.find((m) => m.name === "Croissant Butter").sisa_porsi).toBe(3);
  expect(menu.find((m) => m.name === "Cookies Cokelat").sisa_porsi).toBe(60);
  const detail = (await request(app).get(`/menu/${await idMenu("Croissant Butter")}`)).body;
  expect(detail.sisa_porsi).toBe(3);
});

test("pesanan melebihi sisa porsi ditolak; tepat sisa porsi diterima", async () => {
  await setStok("Croissant Beku", 3);
  const lebih = await pesan([["Croissant Butter", 5]]);
  expect([lebih.status, lebih.body.message]).toEqual([400, "Croissant Butter hanya tersisa 3 porsi"]);
  expect((await pesan([["Croissant Butter", 3]])).status).toBe(201);
});

test("bahan yang dipakai beberapa menu dijumlahkan", async () => {
  await setStok("Cup 16oz", 3);
  expect((await pesan([["Kopi Susu Gula Aren", 2]])).status).toBe(201);
  const gabung = await pesan([["Kopi Susu Gula Aren", 2], ["Americano", 2]]);
  expect([gabung.status, gabung.body.message]).toEqual([400, "Stok Cup 16oz tidak cukup untuk seluruh pesanan ini"]);
});

test("menu yang sama di dua baris (catatan berbeda) dihitung bersama", async () => {
  await setStok("Croissant Beku", 3);
  const res = await request(app).post("/pesanan").set(auth(customer)).send({
    jenis_pesanan: "dine_in",
    items: [
      { id_menu: await idMenu("Croissant Butter"), jumlah: 2, catatan_item: "hangat" },
      { id_menu: await idMenu("Croissant Butter"), jumlah: 2 },
    ],
  });
  expect([res.status, res.body.message]).toEqual([400, "Croissant Butter hanya tersisa 3 porsi"]);
});

test("POS kasir juga dicek", async () => {
  await setStok("Croissant Beku", 1);
  const res = await request(app).post("/pos/transaksi").set(auth(kasir))
    .send({ jenis_pesanan: "dine_in", items: [{ id_menu: await idMenu("Croissant Butter"), jumlah: 2 }], pembayaran: { metode: "qris" } });
  expect([res.status, res.body.message]).toEqual([400, "Croissant Butter hanya tersisa 1 porsi"]);
});

test("pembayaran pesanan website dicek ulang bila stok berkurang sejak dipesan", async () => {
  await setStok("Croissant Beku", 3);
  const p = (await pesan([["Croissant Butter", 2]])).body;
  await setStok("Croissant Beku", 1);
  const res = await request(app).post(`/pos/transaksi/${p.id_transaksi}/bayar`).set(auth(kasir)).send({ metode: "qris" });
  expect([res.status, res.body.message]).toEqual([400, "Croissant Butter hanya tersisa 1 porsi"]);
  const [t] = await q(`SELECT status_pesanan FROM transaksi WHERE id_transaksi=:id`, { id: p.id_transaksi });
  expect(t.status_pesanan).toBe("menunggu_pembayaran");
});
