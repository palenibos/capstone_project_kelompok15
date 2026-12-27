const { app, request, tokenUntuk, auth } = require("./helpers");
const { sequelize } = require("../models");

let kasir, customer, staff, awal;
const q = async (sql, replacements) => (await sequelize.query(sql, { replacements }))[0];
const idMenu = async (nama) => (await q(`SELECT id FROM "Cuisines" WHERE name=:nama`, { nama }))[0].id;
const stok = async (nama) => Number((await q(`SELECT stok_saat_ini FROM bahan_baku WHERE nama_bahan=:nama`, { nama }))[0].stok_saat_ini);
const jumlahTransaksi = async () => Number((await q(`SELECT count(*) n FROM transaksi`))[0].n);

const pos = (body) => request(app).post("/pos/transaksi").set(auth(kasir)).send(body);
const kkm = async (jumlah = 1) => ({ id_menu: await idMenu("Kopi Kenangan Mantan (Signature)"), jumlah });

beforeAll(async () => {
  kasir = await tokenUntuk("andi@kosanmantan.id");
  customer = await tokenUntuk("rizky@gmail.com");
  staff = await tokenUntuk("budi@kosanmantan.id");
  awal = {
    maxId: (await q(`SELECT max(id_transaksi) m FROM transaksi`))[0].m,
    maxRiwayat: (await q(`SELECT max(id_riwayat_stok) m FROM riwayat_stok`))[0].m,
    bahan: await q(`SELECT id_bahan, stok_saat_ini FROM bahan_baku`),
  };
});

afterAll(async () => {
  await q(`DELETE FROM riwayat_stok WHERE id_riwayat_stok > :m`, { m: awal.maxRiwayat });
  await q(`DELETE FROM pembayaran WHERE id_transaksi > :m`, { m: awal.maxId });
  await q(`DELETE FROM detail_transaksi WHERE id_transaksi > :m`, { m: awal.maxId });
  await q(`DELETE FROM transaksi WHERE id_transaksi > :m`, { m: awal.maxId });
  await q(`SELECT setval(pg_get_serial_sequence('transaksi','id_transaksi'), :m)`, { m: awal.maxId });
  for (const b of awal.bahan) await q(`UPDATE bahan_baku SET stok_saat_ini=:s WHERE id_bahan=:id`, { s: b.stok_saat_ini, id: b.id_bahan });
  await q(`UPDATE "Cuisines" SET "isAvailable"=true`);
  await sequelize.close();
});

test("POS hanya untuk kasir", async () => {
  expect((await request(app).get("/pos/pesanan-masuk")).status).toBe(401);
  expect((await request(app).get("/pos/pesanan-masuk").set(auth(customer))).status).toBe(403);
  expect((await request(app).post("/pos/transaksi").set(auth(staff)).send({})).status).toBe(403);
});

describe("POST /pos/transaksi (pesanan di kasir, langsung dibayar)", () => {
  test("bayar tunai: total + PBJT dihitung server, kembalian benar, status diproses", async () => {
    const res = await pos({ jenis_pesanan: "dine_in", items: [await kkm(2)], pembayaran: { metode: "tunai", nominal_bayar: 60000 } });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      sumber_pesanan: "kasir",
      status_pesanan: "diproses",
      subtotal: 48000,
      pajak_pbjt: 4800,
      total: 52800,
      pembayaran: { metode_pembayaran: "tunai", nominal_bayar: 60000, kembalian: 7200 },
    });
    const [t] = await q(`SELECT coalesce(u."fullName",u.username) kasir FROM transaksi t JOIN karyawan k ON k.id_karyawan=t.id_karyawan JOIN "Users" u ON u.id=k.id_pengguna WHERE t.id_transaksi=:id`, { id: res.body.id_transaksi });
    expect(t.kasir).toBe("Andi Pratama");
  });

  test("stok bahan berkurang sesuai resep × jumlah dan tercatat 'keluar'", async () => {
    const sebelum = { susu: await stok("Susu Segar"), kopi: await stok("Biji Kopi House Blend"), cup: await stok("Cup 16oz") };
    const res = await pos({ jenis_pesanan: "take_away", items: [await kkm(3)], pembayaran: { metode: "qris" } });
    expect(res.status).toBe(201);
    expect(await stok("Susu Segar")).toBe(sebelum.susu - 450);
    expect(await stok("Biji Kopi House Blend")).toBe(sebelum.kopi - 54);
    expect(await stok("Cup 16oz")).toBe(sebelum.cup - 3);
    const riwayat = await q(`SELECT jenis_perubahan FROM riwayat_stok WHERE id_transaksi=:id`, { id: res.body.id_transaksi });
    expect(riwayat).toHaveLength(5);
    expect(riwayat.every((r) => r.jenis_perubahan === "keluar")).toBe(true);
  });

  test("QRIS dan debit: nominal = total, tanpa kembalian", async () => {
    const res = await pos({ jenis_pesanan: "dine_in", items: [await kkm(1)], pembayaran: { metode: "debit", nominal_bayar: 999999 } });
    expect(res.body.pembayaran).toMatchObject({ metode_pembayaran: "debit", nominal_bayar: 26400, kembalian: 0 });
  });

  test("uang tunai kurang ditolak dan tidak ada yang tersimpan", async () => {
    const n = await jumlahTransaksi();
    const susu = await stok("Susu Segar");
    const res = await pos({ jenis_pesanan: "dine_in", items: [await kkm(2)], pembayaran: { metode: "tunai", nominal_bayar: 40000 } });
    expect([res.status, res.body.message]).toEqual([400, "Uang tunai kurang dari total"]);
    expect(await jumlahTransaksi()).toBe(n);
    expect(await stok("Susu Segar")).toBe(susu);
  });

  test.each([
    [{ metode: "transfer" }, "Metode pembayaran harus tunai, QRIS, atau debit"],
    [undefined, "Metode pembayaran harus tunai, QRIS, atau debit"],
    [{ metode: "tunai" }, "Nominal uang tunai wajib diisi"],
  ])("pembayaran tidak valid %p → 400", async (pembayaran, pesan) => {
    const res = await pos({ jenis_pesanan: "dine_in", items: [await kkm(1)], pembayaran });
    expect([res.status, res.body.message]).toEqual([400, pesan]);
  });

  test("no HP customer mengaitkan transaksi ke pelanggan; nomor tak dikenal ditolak", async () => {
    const ok = await pos({ jenis_pesanan: "dine_in", no_hp: "081300000002", items: [await kkm(1)], pembayaran: { metode: "qris" } });
    expect(ok.body.pelanggan).toMatchObject({ nama: "Salsa Amelia" });
    const plus62 = await pos({ jenis_pesanan: "dine_in", no_hp: "+62 813-0000-0002", items: [await kkm(1)], pembayaran: { metode: "qris" } });
    expect(plus62.body.pelanggan).toMatchObject({ nama: "Salsa Amelia" });
    const salah = await pos({ jenis_pesanan: "dine_in", no_hp: "089999999999", items: [await kkm(1)], pembayaran: { metode: "qris" } });
    expect([salah.status, salah.body.message]).toEqual([400, "Nomor HP belum terdaftar sebagai customer"]);
  });

  test("menu yang habis ditolak di POS", async () => {
    await q(`UPDATE "Cuisines" SET "isAvailable"=false WHERE name='Mariposa'`);
    const res = await pos({ jenis_pesanan: "dine_in", items: [{ id_menu: await idMenu("Mariposa"), jumlah: 1 }], pembayaran: { metode: "qris" } });
    await q(`UPDATE "Cuisines" SET "isAvailable"=true WHERE name='Mariposa'`);
    expect([res.status, res.body.message]).toEqual([400, "Mariposa sedang habis"]);
  });
});

describe("pesanan website dibayar di kasir", () => {
  let pesanan;
  beforeAll(async () => {
    pesanan = (await request(app).post("/pesanan").set(auth(customer)).send({ jenis_pesanan: "take_away", items: [await kkm(1)] })).body;
  });

  test("muncul di Pesanan Masuk dengan nama customer", async () => {
    const res = await request(app).get("/pos/pesanan-masuk").set(auth(kasir));
    const ini = res.body.find((p) => p.id_transaksi === pesanan.id_transaksi);
    expect(ini).toMatchObject({ no_transaksi: pesanan.no_transaksi, total: 26400, pelanggan: { nama: "Rizky Ramadhan" } });
    expect(res.body.every((p) => p.status_pesanan === "menunggu_pembayaran" && p.sumber_pesanan === "website")).toBe(true);
  });

  test("kasir membayar → status diproses dan terlihat oleh customer; tidak bisa dibayar dua kali", async () => {
    const bayar = await request(app).post(`/pos/transaksi/${pesanan.id_transaksi}/bayar`).set(auth(kasir)).send({ metode: "tunai", nominal_bayar: 30000 });
    expect(bayar.status).toBe(200);
    expect(bayar.body).toMatchObject({ status_pesanan: "diproses", pembayaran: { kembalian: 3600 } });
    const dilihat = await request(app).get(`/pesanan/${pesanan.no_transaksi}`).set(auth(customer));
    expect(dilihat.body.status_pesanan).toBe("diproses");
    const lagi = await request(app).post(`/pos/transaksi/${pesanan.id_transaksi}/bayar`).set(auth(kasir)).send({ metode: "qris" });
    expect([lagi.status, lagi.body.message]).toEqual([400, "Pesanan sudah dibayar"]);
  });

  test("ubah status diproses → siap diambil → selesai; mundur ditolak", async () => {
    const ubah = (status) => request(app).patch(`/pos/transaksi/${pesanan.id_transaksi}/status`).set(auth(kasir)).send({ status });
    expect((await ubah("siap_diambil")).body.status_pesanan).toBe("siap_diambil");
    expect((await ubah("selesai")).body.status_pesanan).toBe("selesai");
    const mundur = await ubah("diproses");
    expect([mundur.status, mundur.body.message]).toEqual([400, "Status selesai tidak dapat diubah menjadi diproses"]);
  });

  test("pesanan yang belum dibayar bisa dibatalkan, yang sudah dibayar tidak", async () => {
    const baru = (await request(app).post("/pesanan").set(auth(customer)).send({ jenis_pesanan: "dine_in", items: [await kkm(1)] })).body;
    const batal = await request(app).patch(`/pos/transaksi/${baru.id_transaksi}/status`).set(auth(kasir)).send({ status: "batal" });
    expect(batal.body.status_pesanan).toBe("batal");
    const dibayar = await pos({ jenis_pesanan: "dine_in", items: [await kkm(1)], pembayaran: { metode: "qris" } });
    const tolak = await request(app).patch(`/pos/transaksi/${dibayar.body.id_transaksi}/status`).set(auth(kasir)).send({ status: "batal" });
    expect(tolak.status).toBe(400);
  });
});

describe("daftar transaksi dan struk", () => {
  test("GET /pos/transaksi: transaksi hari ini, terbaru dulu, bisa difilter status", async () => {
    const res = await request(app).get("/pos/transaksi").set(auth(kasir));
    expect(res.status).toBe(200);
    expect(res.body.length).toBeGreaterThan(3);
    expect(new Date(res.body[0].tanggal_waktu) >= new Date(res.body[1].tanggal_waktu)).toBe(true);
    const selesai = (await request(app).get("/pos/transaksi?status=selesai").set(auth(kasir))).body;
    expect(selesai.every((t) => t.status_pesanan === "selesai")).toBe(true);
  });

  test("struk berisi data lengkap; transaksi belum dibayar tidak punya struk", async () => {
    const t = await pos({ jenis_pesanan: "dine_in", items: [await kkm(2)], pembayaran: { metode: "tunai", nominal_bayar: 100000 } });
    const res = await request(app).get(`/pos/transaksi/${t.body.id_transaksi}/struk`).set(auth(kasir));
    expect(res.body).toMatchObject({
      kafe: { nama: "Kosan Mantan Coffee" },
      no_transaksi: t.body.no_transaksi,
      kasir: "Andi Pratama",
      subtotal: 48000,
      pajak_pbjt: 4800,
      total: 52800,
      pembayaran: { metode_pembayaran: "tunai", nominal_bayar: 100000, kembalian: 47200 },
    });
    expect(res.body.items[0]).toMatchObject({ nama: "Kopi Kenangan Mantan (Signature)", jumlah: 2, harga_satuan: 24000, subtotal: 48000 });
    const belum = (await request(app).post("/pesanan").set(auth(customer)).send({ jenis_pesanan: "dine_in", items: [await kkm(1)] })).body;
    const tolak = await request(app).get(`/pos/transaksi/${belum.id_transaksi}/struk`).set(auth(kasir));
    expect([tolak.status, tolak.body.message]).toEqual([400, "Transaksi belum dibayar"]);
  });
});
