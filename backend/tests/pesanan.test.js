const { app, request, tokenUntuk, auth } = require("./helpers");
const { sequelize } = require("../models");

let rizky, salsa, kasir, maxId;
const q = async (sql) => (await sequelize.query(sql))[0];
const idMenu = async (nama) => (await q(`SELECT id FROM "Cuisines" WHERE name='${nama}'`))[0].id;

beforeAll(async () => {
  rizky = await tokenUntuk("rizky@gmail.com");
  salsa = await tokenUntuk("salsa@gmail.com");
  kasir = await tokenUntuk("andi@kosanmantan.id");
  maxId = (await q(`SELECT max(id_transaksi) m FROM transaksi`))[0].m;
});

afterAll(async () => {
  await q(`DELETE FROM detail_transaksi WHERE id_transaksi > ${maxId}`);
  await q(`DELETE FROM transaksi WHERE id_transaksi > ${maxId}`);
  await q(`SELECT setval(pg_get_serial_sequence('transaksi','id_transaksi'), ${maxId})`);
  await q(`UPDATE "Cuisines" SET "isAvailable"=true`);
  await sequelize.close();
});

test("GET /menu/terlaris membalas 5 menu terlaris 7 hari terakhir", async () => {
  const res = await request(app).get("/menu/terlaris");
  expect(res.status).toBe(200);
  expect(res.body).toHaveLength(5);
  expect(res.body[0]).toMatchObject({ name: "Kopi Kenangan Mantan (Signature)" });
  expect(res.body[0].terjual).toBeGreaterThan(res.body[4].terjual);
});

describe("POST /pesanan", () => {
  test("customer memesan: harga dihitung ulang di server, status menunggu pembayaran", async () => {
    const kkm = await idMenu("Kopi Kenangan Mantan (Signature)");
    const tahu = await idMenu("Tahu Aci");
    const res = await request(app).post("/pesanan").set(auth(rizky)).send({
      jenis_pesanan: "take_away",
      catatan: "tanpa sedotan",
      items: [
        { id_menu: kkm, jumlah: 2, catatan_item: "Dingin · Less sugar", harga_satuan: 1 },
        { id_menu: tahu, jumlah: 1 },
      ],
    });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      status_pesanan: "menunggu_pembayaran",
      jenis_pesanan: "take_away",
      subtotal: 66000,
      potongan_voucher: 0,
      pajak_pbjt: 6600,
      total: 72600,
      catatan: "tanpa sedotan",
    });
    expect(res.body.no_transaksi).toBe(`TRX-${String(res.body.id_transaksi).padStart(4, "0")}`);
    expect(res.body.items[0]).toMatchObject({ nama: "Kopi Kenangan Mantan (Signature)", jumlah: 2, harga_satuan: 24000, subtotal: 48000, catatan_item: "Dingin · Less sugar" });
    const [t] = await q(`SELECT t.sumber_pesanan, u.email FROM transaksi t JOIN pelanggan p ON p.id_pelanggan=t.id_pelanggan JOIN "Users" u ON u.id=p.id_pengguna WHERE t.id_transaksi=${res.body.id_transaksi}`);
    expect(t).toEqual({ sumber_pesanan: "website", email: "rizky@gmail.com" });
  });

  test("tambah pesanan membuat transaksi baru dengan nomor berikutnya", async () => {
    const a = await request(app).post("/pesanan").set(auth(rizky)).send({ jenis_pesanan: "dine_in", items: [{ id_menu: await idMenu("Americano / Long Black"), jumlah: 1 }] });
    const b = await request(app).post("/pesanan").set(auth(rizky)).send({ jenis_pesanan: "dine_in", items: [{ id_menu: await idMenu("Americano / Long Black"), jumlah: 1 }] });
    expect(b.body.id_transaksi).toBe(a.body.id_transaksi + 1);
    expect(b.body.no_transaksi).not.toBe(a.body.no_transaksi);
  });

  test("hanya customer yang bisa memesan lewat website", async () => {
    expect((await request(app).post("/pesanan").send({})).status).toBe(401);
    expect((await request(app).post("/pesanan").set(auth(kasir)).send({})).status).toBe(403);
  });

  test("menu yang habis ditolak", async () => {
    await q(`UPDATE "Cuisines" SET "isAvailable"=false WHERE name='Churros'`);
    const res = await request(app).post("/pesanan").set(auth(rizky)).send({ jenis_pesanan: "dine_in", items: [{ id_menu: await idMenu("Churros"), jumlah: 1 }] });
    await q(`UPDATE "Cuisines" SET "isAvailable"=true WHERE name='Churros'`);
    expect([res.status, res.body.message]).toEqual([400, "Churros sedang habis"]);
  });

  test.each([
    [{ jenis_pesanan: "dine_in", items: [] }, "Keranjang masih kosong"],
    [{ jenis_pesanan: "delivery", items: [{ id_menu: 1, jumlah: 1 }] }, "Jenis pesanan harus Makan di Tempat atau Bawa Pulang"],
    [{ jenis_pesanan: "dine_in", items: [{ id_menu: 1, jumlah: 0 }] }, "Jumlah setiap menu 1 sampai 20"],
    [{ jenis_pesanan: "dine_in", items: [{ id_menu: 1, jumlah: 1.5 }] }, "Jumlah setiap menu 1 sampai 20"],
    [{ jenis_pesanan: "dine_in", items: [{ id_menu: 99999, jumlah: 1 }] }, "Menu tidak ditemukan"],
  ])("pesanan tidak valid %p → 400", async (body, pesan) => {
    const res = await request(app).post("/pesanan").set(auth(rizky)).send(body);
    expect([res.status, res.body.message]).toEqual([400, pesan]);
  });
});

describe("melihat pesanan", () => {
  test("GET /pesanan/:no hanya untuk pemiliknya", async () => {
    const buat = await request(app).post("/pesanan").set(auth(rizky)).send({ jenis_pesanan: "dine_in", items: [{ id_menu: await idMenu("Caramel Macchiato Velvet"), jumlah: 1 }] });
    const no = buat.body.no_transaksi;
    const milik = await request(app).get(`/pesanan/${no}`).set(auth(rizky));
    expect(milik.status).toBe(200);
    expect(milik.body).toMatchObject({ no_transaksi: no, status_pesanan: "menunggu_pembayaran", total: 31900 });
    expect((await request(app).get(`/pesanan/${no}`).set(auth(salsa))).status).toBe(404);
    expect((await request(app).get(`/pesanan/TRX-XYZ`).set(auth(rizky))).status).toBe(404);
  });

  test("GET /pesanan/saya: riwayat pesanan milik sendiri, terbaru dulu", async () => {
    const res = await request(app).get("/pesanan/saya").set(auth(rizky));
    expect(res.status).toBe(200);
    expect(res.body.length).toBeGreaterThan(3);
    expect(new Date(res.body[0].tanggal_waktu) >= new Date(res.body[1].tanggal_waktu)).toBe(true);
    expect(res.body[0].items.length).toBeGreaterThan(0);
  });

  test("GET /me untuk customer menyertakan saldo poin", async () => {
    const res = await request(app).get("/me").set(auth(rizky));
    expect(res.body).toMatchObject({ role: "customer", saldo_poin: expect.any(Number), no_hp: "081300000001" });
  });
});
