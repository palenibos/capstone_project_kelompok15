const request = require("supertest");
const app = require("../app");
const { sequelize } = require("../models");
afterAll(() => sequelize.close());

test("tes memakai database test, bukan database development", () => {
  expect(sequelize.getDatabaseName()).toMatch(/_test$/);
});

test("GET / membalas 200", async () => {
  const res = await request(app).get("/");
  expect(res.status).toBe(200);
});

describe("semua galat dibalas JSON berbahasa Indonesia", () => {
  const { tokenUntuk, auth } = require("./helpers");

  test("body JSON rusak → 400, bukan halaman HTML", async () => {
    const res = await request(app).post("/login").set("Content-Type", "application/json").send('{"email":');
    expect(res.status).toBe(400);
    expect(res.headers["content-type"]).toMatch(/json/);
    expect(res.body).toEqual({ message: "Format JSON tidak valid" });
  });

  test("tanpa TRUST_PROXY, IP dari header X-Forwarded-For diabaikan (tidak bisa memalsukan IP WiFi kafe)", async () => {
    const token = await tokenUntuk("admin@kosanmantan.id");
    const res = await request(app).get("/pengaturan/absen").set(auth(token)).set("X-Forwarded-For", "203.0.113.5");
    expect(res.status).toBe(200);
    expect(res.body.ip_kamu).not.toBe("203.0.113.5");
  });

  test("alamat yang tidak ada → 404 JSON", async () => {
    const token = await tokenUntuk("admin@kosanmantan.id");
    const res = await request(app).get("/tidak-ada").set(auth(token));
    expect([res.status, res.body]).toEqual([404, { message: "Alamat tidak ditemukan" }]);
  });

  test("nilai yang ditolak database (angka/jam/tanggal tidak valid) → 400, bukan 500", async () => {
    const admin = await tokenUntuk("admin@kosanmantan.id");
    const staff = await tokenUntuk("budi@kosanmantan.id");
    const terlaluBesar = await request(app).post("/stok/laporan").set(auth(staff)).send({ items: [{ id_bahan: 1, sisa_stok: 1e15 }] });
    expect([terlaluBesar.status, terlaluBesar.body.message]).toEqual([400, "Format data tidak valid"]);
    const menu = await request(app).put("/menu/abc").set(auth(admin)).send({ name: "X" });
    expect([menu.status, menu.body.message]).toEqual([400, "Format data tidak valid"]);
  });
});
