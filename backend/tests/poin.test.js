const { app, request, tokenUntuk, auth } = require("./helpers");
const { sequelize } = require("../models");
const tanggalWib = require("../helpers/tanggalWib");

let rizky, salsa, kasir, admin, awal;
const q = async (sql, replacements) => (await sequelize.query(sql, { replacements }))[0];
const idMenu = async (nama) => (await q(`SELECT id FROM "Cuisines" WHERE name=:nama`, { nama }))[0].id;
const idReward = async (nama) => (await q(`SELECT id_reward FROM reward WHERE nama_reward=:nama`, { nama }))[0].id_reward;
const saldo = async (email) => (await q(`SELECT p.saldo_poin FROM pelanggan p JOIN "Users" u ON u.id=p.id_pengguna WHERE u.email=:email`, { email }))[0].saldo_poin;
const setSaldo = (email, n) => q(`UPDATE pelanggan SET saldo_poin=:n WHERE id_pengguna=(SELECT id FROM "Users" WHERE email=:email)`, { n, email });
const tukar = async (token, nama) => request(app).post(`/poin/reward/${await idReward(nama)}/tukar`).set(auth(token));
const pesanWeb = async (token, items, kode_voucher) =>
  request(app).post("/pesanan").set(auth(token)).send({ jenis_pesanan: "dine_in", kode_voucher, items: await Promise.all(items.map(async ([n, j]) => ({ id_menu: await idMenu(n), jumlah: j }))) });

beforeAll(async () => {
  [rizky, salsa, kasir, admin] = await Promise.all(["rizky@gmail.com", "salsa@gmail.com", "andi@kosanmantan.id", "admin@kosanmantan.id"].map((e) => tokenUntuk(e)));
  awal = {
    maxId: (await q(`SELECT max(id_transaksi) m FROM transaksi`))[0].m,
    maxRiwayatStok: (await q(`SELECT max(id_riwayat_stok) m FROM riwayat_stok`))[0].m,
    maxRiwayatPoin: (await q(`SELECT coalesce(max(id_riwayat_poin),0) m FROM riwayat_poin`))[0].m,
    maxReward: (await q(`SELECT max(id_reward) m FROM reward`))[0].m,
    pelanggan: await q(`SELECT id_pelanggan, saldo_poin FROM pelanggan`),
    reward: await q(`SELECT id_reward, kuota, status_aktif, to_char(berlaku_hingga,'YYYY-MM-DD') AS berlaku_hingga, nilai_potongan FROM reward`),
    bahan: await q(`SELECT id_bahan, stok_saat_ini FROM bahan_baku`),
  };
});

afterAll(async () => {
  await q(`DELETE FROM riwayat_poin WHERE id_riwayat_poin > :m`, { m: awal.maxRiwayatPoin });
  await q(`DELETE FROM riwayat_stok WHERE id_riwayat_stok > :m`, { m: awal.maxRiwayatStok });
  await q(`DELETE FROM pembayaran WHERE id_transaksi > :m`, { m: awal.maxId });
  await q(`DELETE FROM detail_transaksi WHERE id_transaksi > :m`, { m: awal.maxId });
  await q(`DELETE FROM transaksi WHERE id_transaksi > :m`, { m: awal.maxId });
  await q(`DELETE FROM penukaran_poin`);
  await q(`DELETE FROM reward WHERE id_reward > :m`, { m: awal.maxReward });
  await q(`SELECT setval(pg_get_serial_sequence('transaksi','id_transaksi'), :m)`, { m: awal.maxId });
  for (const p of awal.pelanggan) await q(`UPDATE pelanggan SET saldo_poin=:s WHERE id_pelanggan=:id`, { s: p.saldo_poin, id: p.id_pelanggan });
  for (const r of awal.reward) await q(`UPDATE reward SET kuota=:k, status_aktif=:a, berlaku_hingga=:b, nilai_potongan=:n WHERE id_reward=:id`, { k: r.kuota, a: r.status_aktif, b: r.berlaku_hingga, n: r.nilai_potongan, id: r.id_reward });
  for (const b of awal.bahan) await q(`UPDATE bahan_baku SET stok_saat_ini=:s WHERE id_bahan=:id`, { s: b.stok_saat_ini, id: b.id_bahan });
  await q(`UPDATE "Cuisines" SET "isAvailable"=true`);
  await sequelize.close();
});

describe("akumulasi poin", () => {
  test("data contoh: saldo setiap pelanggan = jumlah riwayat poinnya", async () => {
    const rows = await q(`SELECT p.saldo_poin, coalesce((SELECT sum(jumlah_poin) FROM riwayat_poin r WHERE r.id_pelanggan=p.id_pelanggan),0)::int AS total FROM pelanggan p`);
    expect(rows.every((r) => r.saldo_poin === r.total)).toBe(true);
    expect(rows.some((r) => r.saldo_poin > 0)).toBe(true);
  });

  test("pembayaran dengan customer menambah floor(total / 25.000) poin dan tercetak di struk", async () => {
    const sebelum = await saldo("salsa@gmail.com");
    const res = await request(app).post("/pos/transaksi").set(auth(kasir)).send({
      jenis_pesanan: "dine_in", no_hp: "081300000002",
      items: [{ id_menu: await idMenu("Kopi Kenangan Mantan (Signature)"), jumlah: 2 }, { id_menu: await idMenu("Tahu Aci"), jumlah: 1 }],
      pembayaran: { metode: "qris" },
    });
    expect(res.body.total).toBe(72600);
    expect(await saldo("salsa@gmail.com")).toBe(sebelum + 2);
    const [r] = await q(`SELECT jenis_aktivitas, jumlah_poin FROM riwayat_poin WHERE id_transaksi=:id`, { id: res.body.id_transaksi });
    expect(r).toEqual({ jenis_aktivitas: "transaksi", jumlah_poin: 2 });
    const struk = await request(app).get(`/pos/transaksi/${res.body.id_transaksi}/struk`).set(auth(kasir));
    expect(struk.body.poin_didapat).toBe(2);
  });

  test("transaksi tanpa customer tidak menghasilkan poin", async () => {
    const res = await request(app).post("/pos/transaksi").set(auth(kasir)).send({ jenis_pesanan: "dine_in", items: [{ id_menu: await idMenu("Caramel Macchiato Velvet"), jumlah: 4 }], pembayaran: { metode: "qris" } });
    expect(await q(`SELECT 1 FROM riwayat_poin WHERE id_transaksi=:id`, { id: res.body.id_transaksi })).toHaveLength(0);
    expect((await request(app).get(`/pos/transaksi/${res.body.id_transaksi}/struk`).set(auth(kasir))).body.poin_didapat).toBe(0);
  });

  test("GET /poin/saya: saldo, aturan, riwayat terbaru dulu dengan halaman", async () => {
    const res = await request(app).get("/poin/saya?halaman=1").set(auth(salsa));
    expect(res.body).toMatchObject({ saldo: await saldo("salsa@gmail.com"), aturan: { rupiah_per_poin: 25000 } });
    expect(res.body.riwayat[0]).toMatchObject({ jenis_aktivitas: "transaksi", jumlah_poin: 2 });
    expect(res.body.riwayat.length).toBeLessThanOrEqual(20);
    expect(res.body).toHaveProperty("total_halaman");
  });
});

describe("tukar poin", () => {
  test("daftar reward hanya yang aktif, berkuota, dan belum lewat", async () => {
    await q(`UPDATE reward SET status_aktif=false WHERE nama_reward='Potongan Rp25.000'`);
    const nama = (await request(app).get("/poin/reward").set(auth(rizky))).body.map((r) => r.nama_reward);
    await q(`UPDATE reward SET status_aktif=true WHERE nama_reward='Potongan Rp25.000'`);
    expect(nama).toEqual(expect.arrayContaining(["Potongan Rp10.000", "Gratis Americano", "Tiket Live Music Jumat"]));
    expect(nama).not.toContain("Potongan Rp25.000");
  });

  test("poin kurang ditolak dengan jumlah kekurangannya", async () => {
    await setSaldo("rizky@gmail.com", 50);
    const res = await tukar(rizky, "Potongan Rp10.000");
    expect([res.status, res.body.message]).toEqual([400, "Poin kamu kurang 50 untuk menukar reward ini"]);
  });

  test("tukar berhasil: saldo & kuota berkurang, kode voucher unik, tercatat di riwayat", async () => {
    await setSaldo("rizky@gmail.com", 500);
    const [{ kuota }] = await q(`SELECT kuota FROM reward WHERE nama_reward='Potongan Rp10.000'`);
    const res = await tukar(rizky, "Potongan Rp10.000");
    expect(res.status).toBe(201);
    expect(res.body.kode_voucher).toMatch(/^KMC-[A-HJ-NP-Z2-9]{4}$/);
    expect(res.body).toMatchObject({ status_penukaran: "aktif", saldo: 400 });
    expect(await saldo("rizky@gmail.com")).toBe(400);
    expect((await q(`SELECT kuota FROM reward WHERE nama_reward='Potongan Rp10.000'`))[0].kuota).toBe(kuota - 1);
    const poin = (await request(app).get("/poin/saya").set(auth(rizky))).body;
    expect(poin.riwayat[0]).toMatchObject({ jenis_aktivitas: "penukaran", jumlah_poin: -100 });
    const voucher = (await request(app).get("/poin/voucher").set(auth(rizky))).body;
    expect(voucher.find((v) => v.kode_voucher === res.body.kode_voucher)).toMatchObject({ nama_reward: "Potongan Rp10.000", status_penukaran: "aktif", nilai_potongan: 10000 });
  });

  test("kuota habis dan reward kedaluwarsa ditolak", async () => {
    await q(`UPDATE reward SET kuota=0 WHERE nama_reward='Gratis Americano'`);
    const habis = await tukar(rizky, "Gratis Americano");
    expect([habis.status, habis.body.message]).toEqual([400, "Kuota reward sudah habis"]);
    await q(`UPDATE reward SET kuota=5, berlaku_hingga=:t WHERE nama_reward='Gratis Americano'`, { t: tanggalWib(-1) });
    const lewat = await tukar(rizky, "Gratis Americano");
    expect([lewat.status, lewat.body.message]).toEqual([400, "Reward tidak tersedia"]);
  });

  test("hanya customer yang bisa menukar poin", async () => {
    expect((await tukar(kasir, "Potongan Rp10.000")).status).toBe(403);
  });
});

describe("voucher saat checkout", () => {
  let kode;
  beforeAll(async () => {
    await setSaldo("rizky@gmail.com", 1000);
    kode = (await tukar(rizky, "Potongan Rp10.000")).body.kode_voucher;
  });

  test("pesanan website dengan voucher: PBJT dihitung setelah potongan", async () => {
    const res = await pesanWeb(rizky, [["Kopi Kenangan Mantan (Signature)", 2]], kode);
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ subtotal: 48000, potongan_voucher: 10000, pajak_pbjt: 3800, total: 41800, voucher: { kode_voucher: kode } });
    const lagi = await pesanWeb(rizky, [["Americano / Long Black", 1]], kode);
    expect([lagi.status, lagi.body.message]).toEqual([400, "Voucher sedang dipakai pesanan lain"]);

    const bayar = await request(app).post(`/pos/transaksi/${res.body.id_transaksi}/bayar`).set(auth(kasir)).send({ metode: "qris" });
    expect(bayar.status).toBe(200);
    expect((await q(`SELECT status_penukaran FROM penukaran_poin WHERE kode_voucher=:kode`, { kode }))[0].status_penukaran).toBe("terpakai");
    const pakaiLagi = await pesanWeb(rizky, [["Americano / Long Black", 1]], kode);
    expect([pakaiLagi.status, pakaiLagi.body.message]).toEqual([400, "Voucher sudah terpakai"]);
  });

  test("pesanan dibatalkan: voucher bisa dipakai lagi", async () => {
    const k = (await tukar(rizky, "Potongan Rp10.000")).body.kode_voucher;
    const p = (await pesanWeb(rizky, [["Americano / Long Black", 1]], k)).body;
    await request(app).patch(`/pos/transaksi/${p.id_transaksi}/status`).set(auth(kasir)).send({ status: "batal" });
    expect((await pesanWeb(rizky, [["Americano / Long Black", 1]], k)).status).toBe(201);
  });

  test("potongan tidak melebihi subtotal", async () => {
    await q(`UPDATE reward SET nilai_potongan=50000 WHERE nama_reward='Potongan Rp10.000'`);
    const k = (await tukar(rizky, "Potongan Rp10.000")).body.kode_voucher;
    const res = await pesanWeb(rizky, [["Tahu Aci", 1]], k);
    expect(res.body).toMatchObject({ subtotal: 18000, potongan_voucher: 18000, pajak_pbjt: 0, total: 0 });
  });

  test.each([
    ["milik orang lain", async () => { await setSaldo("salsa@gmail.com", 500); return (await tukar(salsa, "Potongan Rp10.000")).body.kode_voucher; }, "Voucher tidak ditemukan"],
    ["kode asal", async () => "KMC-ZZZZ", "Voucher tidak ditemukan"],
    ["voucher event", async () => (await tukar(rizky, "Tiket Live Music Jumat")).body.kode_voucher, "Voucher event tidak dapat dipakai sebagai potongan belanja"],
  ])("voucher %s ditolak", async (_, buatKode, pesan) => {
    const res = await pesanWeb(rizky, [["Americano / Long Black", 1]], await buatKode());
    expect([res.status, res.body.message]).toEqual([400, pesan]);
  });

  test("voucher kedaluwarsa ditolak dan statusnya berubah", async () => {
    const k = (await tukar(rizky, "Potongan Rp25.000")).body.kode_voucher;
    await q(`UPDATE reward SET berlaku_hingga=:t WHERE nama_reward='Potongan Rp25.000'`, { t: tanggalWib(-1) });
    const res = await pesanWeb(rizky, [["Americano / Long Black", 1]], k);
    expect([res.status, res.body.message]).toEqual([400, "Voucher sudah kedaluwarsa"]);
    expect((await q(`SELECT status_penukaran FROM penukaran_poin WHERE kode_voucher=:k`, { k }))[0].status_penukaran).toBe("kedaluwarsa");
  });

  test("POS: cek voucher, pakai tanpa no HP mengaitkan pemiliknya, no HP lain ditolak", async () => {
    const k = (await tukar(rizky, "Potongan Rp10.000")).body.kode_voucher;
    const cek = await request(app).post("/pos/voucher/cek").set(auth(kasir)).send({ kode_voucher: k.toLowerCase() });
    expect(cek.body).toMatchObject({ kode_voucher: k, nama_reward: "Potongan Rp10.000", pelanggan: { nama: "Rizky Ramadhan" } });
    const salah = await request(app).post("/pos/transaksi").set(auth(kasir)).send({ jenis_pesanan: "dine_in", no_hp: "081300000002", kode_voucher: k, items: [{ id_menu: await idMenu("Americano / Long Black"), jumlah: 1 }], pembayaran: { metode: "qris" } });
    expect([salah.status, salah.body.message]).toEqual([400, "Voucher bukan milik customer ini"]);
    const ok = await request(app).post("/pos/transaksi").set(auth(kasir)).send({ jenis_pesanan: "dine_in", kode_voucher: k, items: [{ id_menu: await idMenu("Caramel Macchiato Velvet"), jumlah: 2 }], pembayaran: { metode: "tunai", nominal_bayar: 50000 } });
    expect(ok.body).toMatchObject({ subtotal: 58000, potongan_voucher: 50000, pelanggan: { nama: "Rizky Ramadhan" } });
  });

  test("POS: tiket event bisa dicek lalu ditandai terpakai, hanya sekali", async () => {
    await setSaldo("rizky@gmail.com", 500);
    const k = (await tukar(rizky, "Tiket Live Music Jumat")).body.kode_voucher;
    const cek = await request(app).post("/pos/voucher/cek").set(auth(kasir)).send({ kode_voucher: k });
    expect(cek.status).toBe(200);
    expect(cek.body).toMatchObject({ kode_voucher: k, jenis_reward: "event", nama_reward: "Tiket Live Music Jumat", pelanggan: { nama: "Rizky Ramadhan" } });

    const pakai = () => request(app).post("/pos/voucher/tiket").set(auth(kasir)).send({ kode_voucher: k.toLowerCase() });
    const hasil = await Promise.all([pakai(), pakai()]);
    expect(hasil.map((r) => r.status).sort()).toEqual([200, 400]);
    expect(hasil.find((r) => r.status === 200).body).toMatchObject({ kode_voucher: k, jenis_reward: "event", status_penukaran: "terpakai" });
    expect(hasil.find((r) => r.status === 400).body.message).toBe("Voucher sudah terpakai");
    expect((await q(`SELECT status_penukaran FROM penukaran_poin WHERE kode_voucher=:k`, { k }))[0].status_penukaran).toBe("terpakai");

    const lagi = await request(app).post("/pos/voucher/cek").set(auth(kasir)).send({ kode_voucher: k });
    expect([lagi.status, lagi.body.message]).toEqual([400, "Voucher sudah terpakai"]);
  });

  test("POS: tandai tiket menolak voucher belanja, kode asal, dan selain kasir", async () => {
    await setSaldo("rizky@gmail.com", 500);
    const belanja = (await tukar(rizky, "Potongan Rp10.000")).body.kode_voucher;
    const tiket = (kode, token = kasir) => request(app).post("/pos/voucher/tiket").set(auth(token)).send({ kode_voucher: kode });
    const r1 = await tiket(belanja);
    expect([r1.status, r1.body.message]).toEqual([400, "Kode ini voucher belanja, pakai di kolom voucher pesanan"]);
    expect((await q(`SELECT status_penukaran FROM penukaran_poin WHERE kode_voucher=:k`, { k: belanja }))[0].status_penukaran).toBe("aktif");
    const r2 = await tiket("KMC-ZZZZ");
    expect([r2.status, r2.body.message]).toEqual([400, "Voucher tidak ditemukan"]);
    const r3 = await tiket("");
    expect([r3.status, r3.body.message]).toEqual([400, "Kode voucher wajib diisi"]);
    expect((await tiket(belanja, rizky)).status).toBe(403);
  });
});

describe("admin: voucher & reward", () => {
  test("hanya admin", async () => {
    expect((await request(app).get("/reward").set(auth(kasir))).status).toBe(403);
  });

  test("tambah, ubah, dan nonaktifkan reward dengan validasi", async () => {
    const data = { nama_reward: "Gratis Tahu Aci", jenis_reward: "menu_gratis", poin_dibutuhkan: 80, nilai_potongan: 18000, kuota: 25, berlaku_hingga: tanggalWib(30), status_aktif: true };
    const res = await request(app).post("/reward").set(auth(admin)).send(data);
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ ...data, terpakai: 0, ditukar: 0 });
    const ubah = await request(app).put(`/reward/${res.body.id_reward}`).set(auth(admin)).send({ status_aktif: false, kuota: 10 });
    expect(ubah.body).toMatchObject({ status_aktif: false, kuota: 10 });
    const semua = (await request(app).get("/reward").set(auth(admin))).body;
    expect(semua.find((r) => r.id_reward === res.body.id_reward).status_aktif).toBe(false);
  });

  test.each([
    [{ nama_reward: "" }, "Nama reward wajib diisi"],
    [{ jenis_reward: "diskon" }, "Jenis reward harus voucher, menu_gratis, atau event"],
    [{ poin_dibutuhkan: 0 }, "Poin dibutuhkan harus bilangan bulat lebih dari 0"],
    [{ kuota: -1 }, "Kuota harus bilangan bulat 0 atau lebih"],
    [{ nilai_potongan: -5 }, "Nilai potongan harus bilangan bulat 0 atau lebih"],
    [{ berlaku_hingga: "31-12-2026" }, "Tanggal berlaku harus YYYY-MM-DD"],
  ])("reward tidak valid %p → 400", async (salah, pesan) => {
    const dasar = { nama_reward: "X", jenis_reward: "voucher", poin_dibutuhkan: 10, nilai_potongan: 1000, kuota: 1, berlaku_hingga: tanggalWib(10) };
    const res = await request(app).post("/reward").set(auth(admin)).send({ ...dasar, ...salah });
    expect([res.status, res.body.message]).toEqual([400, pesan]);
  });

  test("daftar penukaran terbaru dengan nama customer dan status", async () => {
    const res = await request(app).get("/reward/penukaran").set(auth(admin));
    expect(res.body.length).toBeGreaterThan(3);
    expect(res.body[0]).toEqual(expect.objectContaining({ kode_voucher: expect.stringMatching(/^KMC-/), customer: expect.any(String), nama_reward: expect.any(String), status_penukaran: expect.any(String) }));
  });
});
