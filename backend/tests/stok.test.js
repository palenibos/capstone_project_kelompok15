const { app, request, tokenUntuk, auth } = require("./helpers");
const { sequelize } = require("../models");

let admin, staff, kasir, awal;
const q = async (sql) => (await sequelize.query(sql))[0];
const idBahan = async (nama) => (await q(`SELECT id_bahan FROM bahan_baku WHERE nama_bahan='${nama}'`))[0].id_bahan;
const stok = async (nama) => Number((await q(`SELECT stok_saat_ini FROM bahan_baku WHERE nama_bahan='${nama}'`))[0].stok_saat_ini);
const tersedia = async (menu) => (await q(`SELECT "isAvailable" FROM "Cuisines" WHERE name='${menu}'`))[0].isAvailable;

beforeAll(async () => {
  admin = await tokenUntuk("admin@kosanmantan.id");
  staff = await tokenUntuk("budi@kosanmantan.id");
  kasir = await tokenUntuk("andi@kosanmantan.id");
  awal = {
    bahan: await q(`SELECT id_bahan, stok_saat_ini FROM bahan_baku`),
    maxRiwayat: (await q(`SELECT coalesce(max(id_riwayat_stok),0) m FROM riwayat_stok`))[0].m,
    maxBahan: (await q(`SELECT max(id_bahan) m FROM bahan_baku`))[0].m,
  };
});

// Kembalikan data seperti hasil seed agar tes file lain tidak terpengaruh.
afterAll(async () => {
  await q(`DELETE FROM riwayat_stok WHERE id_riwayat_stok > ${awal.maxRiwayat}`);
  await q(`DELETE FROM bahan_baku WHERE id_bahan > ${awal.maxBahan}`);
  for (const b of awal.bahan) await q(`UPDATE bahan_baku SET stok_saat_ini=${b.stok_saat_ini} WHERE id_bahan=${b.id_bahan}`);
  await q(`UPDATE "Cuisines" SET "isAvailable"=true`);
  await sequelize.close();
});

describe("menu dan kategori (publik)", () => {
  test("GET /categories membalas 4 kategori", async () => {
    const res = await request(app).get("/categories");
    expect(res.body.map((c) => c.name)).toEqual(["Espresso Based", "Manual Brew", "Artisan Coffee & Non-Coffee", "Camilan"]);
  });

  test("GET /menu menyertakan kategori dan status tersedia, bisa difilter dan dicari", async () => {
    const semua = (await request(app).get("/menu")).body;
    expect(semua[0]).toMatchObject({ name: "Kopi Kenangan Mantan (Signature)", isAvailable: true, Category: { name: "Espresso Based" } });
    const camilan = (await request(app).get("/menu?kategori=Camilan")).body;
    expect(camilan.map((m) => m.name).sort()).toEqual(["Churros", "Tahu Aci", "Tahu Bakso"]);
    const artisan = (await request(app).get(`/menu?kategori=${encodeURIComponent("Artisan Coffee & Non-Coffee")}`)).body;
    expect(artisan.map((m) => m.name).sort()).toEqual(["Caramel Macchiato Velvet", "Dark Choco Hazelnut", "Mariposa"]);
    const americano = (await request(app).get("/menu?cari=americano")).body;
    expect(americano.map((m) => m.name).sort()).toEqual(["Americano / Long Black", "Flavour Americano"]);
  });
});

describe("staff operasional: lapor stok", () => {
  test("hanya staff operasional yang boleh lapor stok", async () => {
    expect((await request(app).get("/stok").set(auth(kasir))).status).toBe(403);
    expect((await request(app).post("/stok/laporan").set(auth(admin)).send({ items: [] })).status).toBe(403);
  });

  test("GET /stok membalas daftar bahan tanpa data lain", async () => {
    const res = await request(app).get("/stok").set(auth(staff));
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(16);
    expect(Object.keys(res.body[0]).sort()).toEqual(["id_bahan", "kategori_bahan", "nama_bahan", "satuan", "stok_saat_ini"]);
  });

  test("laporan stok mengubah stok dan tercatat sebagai opname atas nama pelapor", async () => {
    const id = await idBahan("Susu Segar");
    const res = await request(app).post("/stok/laporan").set(auth(staff))
      .send({ items: [{ id_bahan: id, sisa_stok: 18500, catatan: "sisa kulkas" }] });
    expect(res.status).toBe(201);
    expect(await stok("Susu Segar")).toBe(18500);
    const [r] = await q(`SELECT r.*, u.email FROM riwayat_stok r JOIN "Users" u ON u.id=r.id_pengguna WHERE r.id_bahan=${id} ORDER BY id_riwayat_stok DESC LIMIT 1`);
    expect(r).toMatchObject({ jenis_perubahan: "opname", email: "budi@kosanmantan.id", keterangan: "sisa kulkas" });
    expect([Number(r.stok_sebelum), Number(r.stok_sesudah), Number(r.jumlah)]).toEqual([20000, 18500, -1500]);
    const saya = (await request(app).get("/stok/laporan/saya").set(auth(staff))).body;
    expect(saya[0]).toMatchObject({ nama_bahan: "Susu Segar", stok_sesudah: 18500 });
  });

  test.each([
    [{ items: [] }, "Isi sisa stok minimal satu bahan"],
    [{ items: [{ id_bahan: 1, sisa_stok: -1 }] }, "Sisa stok tidak boleh negatif"],
    [{ items: [{ id_bahan: 1, sisa_stok: "abc" }] }, "Sisa stok harus berupa angka"],
    [{ items: [{ id_bahan: 99999, sisa_stok: 1 }] }, "Bahan tidak ditemukan"],
    [{ items: [{ id_bahan: "abc", sisa_stok: 1 }] }, "Bahan tidak ditemukan"],
  ])("laporan tidak valid %p → 400", async (body, pesan) => {
    const res = await request(app).post("/stok/laporan").set(auth(staff)).send(body);
    expect([res.status, res.body.message]).toEqual([400, pesan]);
  });

  test("stok habis membuat menu tidak tersedia, dan tersedia lagi setelah bahan masuk", async () => {
    const id = await idBahan("Churros Beku");
    await request(app).post("/stok/laporan").set(auth(staff)).send({ items: [{ id_bahan: id, sisa_stok: 0 }] });
    expect(await tersedia("Churros")).toBe(false);
    expect(await tersedia("Tahu Aci")).toBe(true);
    const menu = (await request(app).get("/menu?cari=churros")).body;
    expect(menu[0].isAvailable).toBe(false);

    const res = await request(app).post(`/bahan-baku/${id}/masuk`).set(auth(admin)).send({ jumlah: 30, keterangan: "Supplier Makanan Beku" });
    expect(res.status).toBe(201);
    expect(await stok("Churros Beku")).toBe(30);
    expect(await tersedia("Churros")).toBe(true);
  });
});

describe("admin: stok bahan", () => {
  test("hanya admin yang boleh mengelola bahan baku", async () => {
    expect((await request(app).get("/bahan-baku").set(auth(staff))).status).toBe(403);
  });

  test("GET /bahan-baku membalas status dan laporan terakhir", async () => {
    const res = await request(app).get("/bahan-baku").set(auth(admin));
    const hazelnut = res.body.find((b) => b.nama_bahan === "Sirup Hazelnut");
    expect(hazelnut).toMatchObject({ status: "menipis", stok_saat_ini: 400, stok_minimum: 500 });
    const susu = res.body.find((b) => b.nama_bahan === "Susu Segar");
    expect(susu.status).toBe("aman");
    expect(susu.laporan_terakhir).toMatchObject({ pelapor: "Budi Santoso" });
  });

  test("GET /notifikasi/stok membalas bahan yang menipis atau habis", async () => {
    const res = await request(app).get("/notifikasi/stok").set(auth(admin));
    expect(res.body.map((b) => b.nama_bahan)).toContain("Sirup Hazelnut");
    expect(res.body.every((b) => b.stok_saat_ini <= b.stok_minimum)).toBe(true);
  });

  test("bahan masuk dengan jumlah tidak valid → 400", async () => {
    const res = await request(app).post("/bahan-baku/1/masuk").set(auth(admin)).send({ jumlah: 0 });
    expect([res.status, res.body.message]).toEqual([400, "Jumlah masuk harus lebih dari 0"]);
  });

  test("bahan masuk yang menunggu penjualan selesai tidak menimpa pemakaian stok itu", async () => {
    const id = await idBahan("Gula Aren Cair");
    const awalStok = await stok("Gula Aren Cair");
    // Penjualan lain sedang memakai 5 unit dan memegang kunci baris bahan.
    const jual = await sequelize.transaction();
    await sequelize.query(`UPDATE bahan_baku SET stok_saat_ini = stok_saat_ini - 5 WHERE id_bahan = ${id}`, { transaction: jual });
    const masuk = request(app).post(`/bahan-baku/${id}/masuk`).set(auth(admin)).send({ jumlah: 10 }).then((r) => r);
    // Tunggu sampai permintaan bahan masuk benar-benar tertahan kunci itu.
    for (let i = 0; i < 100; i++) {
      const [{ n }] = await q(`SELECT count(*)::int n FROM pg_stat_activity WHERE wait_event_type = 'Lock' AND datname = current_database()`);
      if (n > 0) break;
      await new Promise((r) => setTimeout(r, 50));
    }
    await jual.commit();
    const res = await masuk;
    expect(res.status).toBe(201);
    expect(await stok("Gula Aren Cair")).toBe(awalStok + 5);
    const [riwayat] = await q(`SELECT jumlah, stok_sebelum, stok_sesudah FROM riwayat_stok WHERE id_bahan = ${id} ORDER BY id_riwayat_stok DESC LIMIT 1`);
    expect([riwayat.jumlah, riwayat.stok_sebelum, riwayat.stok_sesudah].map(Number)).toEqual([10, awalStok - 5, awalStok + 5]);
  });

  test("riwayat stok per bahan, terbaru dulu", async () => {
    const id = await idBahan("Churros Beku");
    const res = await request(app).get(`/bahan-baku/${id}/riwayat`).set(auth(admin));
    expect(res.body[0]).toMatchObject({ jenis_perubahan: "masuk", jumlah: 30, stok_sebelum: 0, stok_sesudah: 30, pelapor: "Admin Kafe" });
    expect(res.body.at(-1).keterangan).toBe("Stok awal");
  });

  test("tambah dan ubah bahan baku", async () => {
    const res = await request(app).post("/bahan-baku").set(auth(admin))
      .send({ nama_bahan: "Sirup Vanila", kategori_bahan: "Sirup", satuan: "ml", stok_saat_ini: 1000, stok_minimum: 300 });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ nama_bahan: "Sirup Vanila", stok_saat_ini: 1000, status: "aman" });
    const ubah = await request(app).put(`/bahan-baku/${res.body.id_bahan}`).set(auth(admin)).send({ stok_minimum: 1500 });
    expect(ubah.body).toMatchObject({ stok_minimum: 1500, status: "menipis" });
    const dup = await request(app).post("/bahan-baku").set(auth(admin)).send({ nama_bahan: "Sirup Vanila", satuan: "ml" });
    expect([dup.status, dup.body.message]).toEqual([400, "Nama bahan sudah ada"]);
    const ganti = await request(app).put(`/bahan-baku/${res.body.id_bahan}`).set(auth(admin)).send({ nama_bahan: "susu segar" });
    expect([ganti.status, ganti.body.message]).toEqual([400, "Nama bahan sudah ada"]);
    const sama = await request(app).put(`/bahan-baku/${res.body.id_bahan}`).set(auth(admin)).send({ nama_bahan: "Sirup vanila" });
    expect([sama.status, sama.body.nama_bahan]).toEqual([200, "Sirup vanila"]);
  });
});
