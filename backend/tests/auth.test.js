const request = require("supertest");
const app = require("../app");
const { sequelize } = require("../models");
afterAll(() => sequelize.close());
const login = (body) => request(app).post("/login").send(body);

test("login tanpa body → 400", async () => {
  const res = await request(app).post("/login");
  expect(res.status).toBe(400);
  expect(res.body.message).toBe("Email atau username wajib diisi");
});
test("login tanpa password → 400", async () => {
  const res = await login({ email: "admin@kosanmantan.id" });
  expect([res.status, res.body.message]).toEqual([400, "Password wajib diisi"]);
});
test("password salah → 401", async () => {
  const res = await login({ email: "admin@kosanmantan.id", password: "salah" });
  expect([res.status, res.body.message]).toEqual([401, "Email atau password salah"]);
});
test("email tidak terdaftar → 401", async () => {
  expect((await login({ email: "tidakada@x.id", password: "password123" })).status).toBe(401);
});
test("login benar → 200 dengan access_token", async () => {
  const res = await login({ email: "admin@kosanmantan.id", password: "password123" });
  expect(res.status).toBe(200);
  expect(typeof res.body.access_token).toBe("string");
});
test("GET /user/:id publik sudah dihapus", async () => {
  const tanpaToken = await request(app).get("/user/1");
  expect(tanpaToken.status).not.toBe(200);
  expect(tanpaToken.body).not.toHaveProperty("email");
  const { body } = await login({ email: "admin@kosanmantan.id", password: "password123" });
  expect((await request(app).get("/user/1").set("Authorization", `Bearer ${body.access_token}`)).status).toBe(404);
});
test("GET /me tidak memuat password", async () => {
  const { body } = await login({ email: "admin@kosanmantan.id", password: "password123" });
  const res = await request(app).get("/me").set("Authorization", `Bearer ${body.access_token}`);
  expect(res.status).toBe(200);
  expect(res.body).not.toHaveProperty("password");
});
test("GET /users/:id untuk pengguna yang tidak ada → 404", async () => {
  const { body } = await login({ email: "admin@kosanmantan.id", password: "password123" });
  const res = await request(app).get("/users/99999").set("Authorization", `Bearer ${body.access_token}`);
  expect([res.status, res.body.message]).toEqual([404, "Data tidak ditemukan"]);
});
test.each([[undefined], ["Bearer"], ["Token abc"], ["Bearer bukan.token.valid"]])(
  "header Authorization %p → 401", async (header) => {
    const req = request(app).get("/me");
    if (header) req.set("Authorization", header);
    expect((await req).status).toBe(401);
  }
);

test.each([[{ email: 123, password: "x" }], [{ email: { a: 1 }, password: "x" }], [{ email: "admin@kosanmantan.id", password: 12345 }]])(
  "login dengan tipe data salah %p → 400", async (body) => {
    expect((await login(body)).status).toBe(400);
  }
);

test("menghapus menu yang sudah pernah terjual → 400 dengan pesan jelas", async () => {
  const { body } = await login({ email: "admin@kosanmantan.id", password: "password123" });
  const res = await request(app).delete("/menu/1").set("Authorization", `Bearer ${body.access_token}`);
  expect(res.status).toBe(400);
  expect(res.body.message).toBe("Data tidak dapat dihapus karena masih dipakai oleh data lain");
});
