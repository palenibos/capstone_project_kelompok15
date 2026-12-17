const jwt = require("jsonwebtoken");
const { app, request, tokenUntuk, auth } = require("./helpers");
const { sequelize } = require("../models");
afterAll(async () => {
  const email = `email IN ('baru@gmail.com', 'hpbaku@gmail.com')`;
  await sequelize.query(`DELETE FROM pelanggan WHERE id_pengguna IN (SELECT id FROM "Users" WHERE ${email})`);
  await sequelize.query(`DELETE FROM "Users" WHERE ${email}`);
});
afterAll(() => sequelize.close());

const login = (body) => request(app).post("/login").send(body);

describe("POST /login", () => {
  test("login dengan email membalas token dan data user beserta role", async () => {
    const res = await login({ email: "admin@kosanmantan.id", password: "password123" });
    expect(res.status).toBe(200);
    expect(res.body.user).toEqual({ id: 1, username: "admin", email: "admin@kosanmantan.id", fullName: "Admin Kafe", role: "admin" });
    expect(jwt.verify(res.body.access_token, process.env.JWT_SECRET)).toMatchObject({ id: 1, role: "admin" });
  });

  test("login dengan username juga bisa", async () => {
    const res = await login({ email: "andi.pratama", password: "password123" });
    expect(res.status).toBe(200);
    expect(res.body.user.role).toBe("kasir");
  });

  test("tanpa email/username → 400", async () => {
    const res = await login({ password: "password123" });
    expect([res.status, res.body.message]).toEqual([400, "Email atau username wajib diisi"]);
  });

  test("akun nonaktif ditolak → 403 'Akun dinonaktifkan'", async () => {
    await sequelize.query(`UPDATE "Users" SET "isActive"=false WHERE email='yoga@gmail.com'`);
    const res = await login({ email: "yoga@gmail.com", password: "password123" });
    await sequelize.query(`UPDATE "Users" SET "isActive"=true WHERE email='yoga@gmail.com'`);
    expect([res.status, res.body.message]).toEqual([403, "Akun dinonaktifkan"]);
  });
});

describe("POST /register (customer)", () => {
  const data = { username: "pelangganbaru", email: "baru@gmail.com", phoneNumber: "081311112222", password: "rahasia123", fullName: "Pelanggan Baru" };

  test("mendaftar membuat akun customer dan baris pelanggan, lalu bisa login", async () => {
    const res = await request(app).post("/register").send({ ...data, role: "admin" });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ username: "pelangganbaru", email: "baru@gmail.com", role: "customer" });
    expect(res.body).not.toHaveProperty("password");
    const [[p]] = await sequelize.query(
      `SELECT p.no_hp FROM pelanggan p JOIN "Users" u ON u.id=p.id_pengguna WHERE u.email='baru@gmail.com'`
    );
    expect(p.no_hp).toBe("081311112222");
    expect(await tokenUntuk("baru@gmail.com", "rahasia123")).toEqual(expect.any(String));
  });

  test("email sudah terdaftar → 400", async () => {
    const res = await request(app).post("/register").send({ ...data, username: "lain" });
    expect([res.status, res.body.message]).toEqual([400, "Email sudah terdaftar"]);
  });

  test("username sudah dipakai → 400", async () => {
    const res = await request(app).post("/register").send({ ...data, email: "lain@gmail.com" });
    expect([res.status, res.body.message]).toEqual([400, "Username sudah dipakai"]);
  });

  test("password kurang dari 8 karakter → 400", async () => {
    const res = await request(app).post("/register").send({ ...data, username: "x2", email: "x2@gmail.com", password: "pendek" });
    expect([res.status, res.body.message]).toEqual([400, "Password minimal 8 karakter"]);
  });

  test("username kosong → 400", async () => {
    const res = await request(app).post("/register").send({ ...data, username: "", email: "x3@gmail.com" });
    expect([res.status, res.body.message]).toEqual([400, "Username wajib diisi"]);
  });

  test("nomor HP disimpan dalam bentuk baku (tanpa spasi/strip, +62 menjadi 0)", async () => {
    const res = await request(app).post("/register").send({ ...data, username: "hpbaku", email: "hpbaku@gmail.com", phoneNumber: "+62 813-1111-3333" });
    expect(res.status).toBe(201);
    const [[p]] = await sequelize.query(
      `SELECT p.no_hp, u."phoneNumber" FROM pelanggan p JOIN "Users" u ON u.id=p.id_pengguna WHERE u.email='hpbaku@gmail.com'`
    );
    expect(p).toEqual({ no_hp: "081311113333", phoneNumber: "081311113333" });
  });

  test.each(["081311112222", "0813-1111-2222", "62 813 1111 2222"])("nomor HP %p sudah dipakai customer lain → 400", async (phoneNumber) => {
    const res = await request(app).post("/register").send({ ...data, username: "hpdobel", email: "hpdobel@gmail.com", phoneNumber });
    expect([res.status, res.body.message]).toEqual([400, "Nomor HP sudah terdaftar"]);
  });

  test("database juga menolak nomor HP ganda, dengan pesan bahasa Indonesia", async () => {
    const errorHandler = require("../middlewares/errorHandler");
    const { Pelanggan } = require("../models");
    const [[admin]] = await sequelize.query(`SELECT id FROM "Users" WHERE email='admin@kosanmantan.id'`);
    const t = await sequelize.transaction();
    const galat = await Pelanggan.create({ id_pengguna: admin.id, no_hp: "081300000001", saldo_poin: 0 }, { transaction: t }).catch((e) => e);
    await t.rollback();
    expect(galat.name).toBe("SequelizeUniqueConstraintError");
    const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };
    errorHandler(galat, {}, res);
    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({ message: "Nomor HP sudah terdaftar" });
  });

  test.each(["12345", "0812abc4567", "08123"])("format nomor HP %p salah → 400", async (phoneNumber) => {
    const res = await request(app).post("/register").send({ ...data, username: "hpsalah", email: "hpsalah@gmail.com", phoneNumber });
    expect([res.status, res.body.message]).toEqual([400, "Nomor HP diawali 0, 9–14 digit"]);
  });
});

describe("masa berlaku token", () => {
  const jwt = require("jsonwebtoken");

  test("token login punya masa berlaku", async () => {
    const { iat, exp } = jwt.decode(await tokenUntuk("citra@kosanmantan.id"));
    expect(exp).toBeGreaterThan(iat);
  });

  test("token yang sudah lewat masa berlakunya → 401 sesi berakhir", async () => {
    const [[citra]] = await sequelize.query(`SELECT id FROM "Users" WHERE email='citra@kosanmantan.id'`);
    const basi = jwt.sign({ id: citra.id, role: "kasir", exp: Math.floor(Date.now() / 1000) - 60 }, process.env.JWT_SECRET);
    const res = await request(app).get("/me").set(auth(basi));
    expect([res.status, res.body.message]).toEqual([401, "Sesi berakhir, silakan login kembali"]);
  });
});

describe("GET /me", () => {
  test("membalas data pengguna yang login tanpa password", async () => {
    const token = await tokenUntuk("citra@kosanmantan.id");
    const res = await request(app).get("/me").set(auth(token));
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ email: "citra@kosanmantan.id", role: "kasir", fullName: "Citra Lestari" });
    expect(res.body).not.toHaveProperty("password");
  });

  test("token milik akun yang lalu dinonaktifkan → 401", async () => {
    const token = await tokenUntuk("nadia@gmail.com");
    await sequelize.query(`UPDATE "Users" SET "isActive"=false WHERE email='nadia@gmail.com'`);
    const res = await request(app).get("/me").set(auth(token));
    await sequelize.query(`UPDATE "Users" SET "isActive"=true WHERE email='nadia@gmail.com'`);
    expect([res.status, res.body.message]).toEqual([401, "Akun dinonaktifkan"]);
  });
});
