const { app, request, tokenUntuk, auth } = require("./helpers");
const { sequelize } = require("../models");
afterAll(async () => {
  // Kembalikan akun seed yang diubah tes ini agar tes file lain tidak terpengaruh.
  const { hashPassword } = require("../helpers/bcrypt");
  await sequelize.query(`UPDATE "Users" SET "fullName"='Budi Santoso', username='budi.santoso' WHERE email='budi@kosanmantan.id'`);
  await sequelize.query(`UPDATE karyawan SET jabatan='Barista', jam_masuk_jadwal='08:00' WHERE id_pengguna=(SELECT id FROM "Users" WHERE email='budi@kosanmantan.id')`);
  await sequelize.query(`UPDATE "Users" SET password=:hash WHERE email='dewi@kosanmantan.id'`, { replacements: { hash: hashPassword("password123") } });
  await sequelize.query(`DELETE FROM karyawan WHERE id_pengguna IN (SELECT id FROM "Users" WHERE email='fani@kosanmantan.id')`);
  await sequelize.query(`DELETE FROM "Users" WHERE email='fani@kosanmantan.id'`);
});
afterAll(() => sequelize.close());

let admin, kasir, customer;
beforeAll(async () => {
  admin = await tokenUntuk("admin@kosanmantan.id");
  kasir = await tokenUntuk("andi@kosanmantan.id");
  customer = await tokenUntuk("rizky@gmail.com");
});

describe("hak akses per role", () => {
  test("tanpa token → 401, kasir dan customer → 403, admin → 200", async () => {
    expect((await request(app).get("/users")).status).toBe(401);
    expect((await request(app).get("/users").set(auth(kasir))).status).toBe(403);
    expect((await request(app).get("/users").set(auth(customer))).status).toBe(403);
    expect((await request(app).get("/users").set(auth(admin))).status).toBe(200);
  });

  test("kelola menu hanya untuk admin", async () => {
    expect((await request(app).delete("/menu/1").set(auth(kasir))).status).toBe(403);
    expect((await request(app).post("/add-food").set(auth(kasir)).send({})).status).toBe(403);
  });

  test("rute lama /u/:id dan /add-user sudah tidak ada", async () => {
    expect((await request(app).get("/u/1").set(auth(admin))).status).toBe(404);
    expect((await request(app).post("/add-user").set(auth(admin)).send({})).status).toBe(404);
  });
});

describe("GET /users", () => {
  test("daftar pengguna tanpa password, berisi jabatan karyawan", async () => {
    const res = await request(app).get("/users").set(auth(admin));
    expect(res.body.length).toBeGreaterThanOrEqual(11);
    expect(res.body.some((u) => "password" in u)).toBe(false);
    const andi = res.body.find((u) => u.email === "andi@kosanmantan.id");
    expect(andi).toMatchObject({ fullName: "Andi Pratama", role: "kasir", isActive: true, jabatan: "Kasir", jam_masuk_jadwal: "08:00:00" });
  });

  test("filter role, status, dan cari", async () => {
    const kasirList = (await request(app).get("/users?role=kasir").set(auth(admin))).body;
    expect(kasirList.every((u) => u.role === "kasir")).toBe(true);
    const cari = (await request(app).get("/users?cari=citra").set(auth(admin))).body;
    expect(cari.map((u) => u.email)).toContain("citra@kosanmantan.id");
    const nonaktif = (await request(app).get("/users?status=nonaktif").set(auth(admin))).body;
    expect(nonaktif.every((u) => u.isActive === false)).toBe(true);
  });
});

describe("POST /users", () => {
  const baru = { fullName: "Fani Nuraini", username: "fani.nuraini", email: "fani@kosanmantan.id", password: "password123", role: "staff_operasional", jabatan: "Barista", jam_masuk_jadwal: "09:00" };

  test("admin menambah staff operasional beserta data karyawan", async () => {
    const res = await request(app).post("/users").set(auth(admin)).send(baru);
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ email: "fani@kosanmantan.id", role: "staff_operasional", jabatan: "Barista", jam_masuk_jadwal: "09:00:00" });
    expect(res.body).not.toHaveProperty("password");
    const token = await tokenUntuk("fani.nuraini");
    expect((await request(app).get("/me").set(auth(token))).body.role).toBe("staff_operasional");
  });

  test("username atau email yang sudah dipakai → 400", async () => {
    const res = await request(app).post("/users").set(auth(admin)).send({ ...baru, email: "fani2@kosanmantan.id" });
    expect([res.status, res.body.message]).toEqual([400, "Username sudah dipakai"]);
  });

  test("role customer tidak bisa dibuat admin → 400", async () => {
    const res = await request(app).post("/users").set(auth(admin)).send({ ...baru, username: "c1", email: "c1@x.id", role: "customer" });
    expect([res.status, res.body.message]).toEqual([400, "Role harus admin, kasir, atau staff_operasional"]);
  });

  test("password kurang dari 8 → 400", async () => {
    const res = await request(app).post("/users").set(auth(admin)).send({ ...baru, username: "c2", email: "c2@x.id", password: "123" });
    expect([res.status, res.body.message]).toEqual([400, "Password minimal 8 karakter"]);
  });
});

describe("PUT /users/:id", () => {
  const idDari = async (email) => (await sequelize.query(`SELECT id FROM "Users" WHERE email='${email}'`))[0][0].id;

  test("mengubah data karyawan; password kosong tidak mengubah password", async () => {
    const id = await idDari("budi@kosanmantan.id");
    const res = await request(app).put(`/users/${id}`).set(auth(admin))
      .send({ fullName: "Budi Santoso S.", username: "budi.santoso", email: "budi@kosanmantan.id", password: "", jabatan: "Head Barista", jam_masuk_jadwal: "07:30" });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ fullName: "Budi Santoso S.", jabatan: "Head Barista", jam_masuk_jadwal: "07:30:00" });
    expect(await tokenUntuk("budi@kosanmantan.id")).toEqual(expect.any(String));
  });

  test("password baru langsung berlaku", async () => {
    const id = await idDari("dewi@kosanmantan.id");
    await request(app).put(`/users/${id}`).set(auth(admin)).send({ password: "passwordBaru9" });
    expect(await tokenUntuk("dewi@kosanmantan.id", "passwordBaru9")).toEqual(expect.any(String));
  });

  test("data customer tidak bisa diubah admin → 403", async () => {
    const id = await idDari("salsa@gmail.com");
    const res = await request(app).put(`/users/${id}`).set(auth(admin)).send({ fullName: "X" });
    expect([res.status, res.body.message]).toEqual([403, "Data customer hanya dapat diubah oleh customer"]);
  });

  test("pengguna tidak ditemukan → 404", async () => {
    expect((await request(app).put("/users/99999").set(auth(admin)).send({})).status).toBe(404);
  });
});

describe("PATCH /users/:id/status", () => {
  test("admin tidak bisa menonaktifkan diri sendiri", async () => {
    const res = await request(app).patch("/users/1/status").set(auth(admin)).send({ isActive: false });
    expect([res.status, res.body.message]).toEqual([400, "Tidak dapat menonaktifkan akun sendiri"]);
  });

  test("akun yang dinonaktifkan tidak bisa login, lalu bisa diaktifkan lagi", async () => {
    const [[{ id }]] = await sequelize.query(`SELECT id FROM "Users" WHERE email='eko@kosanmantan.id'`);
    const off = await request(app).patch(`/users/${id}/status`).set(auth(admin)).send({ isActive: false });
    expect([off.status, off.body.isActive]).toEqual([200, false]);
    expect((await request(app).post("/login").send({ email: "eko@kosanmantan.id", password: "password123" })).status).toBe(403);
    await request(app).patch(`/users/${id}/status`).set(auth(admin)).send({ isActive: true });
    expect(await tokenUntuk("eko@kosanmantan.id")).toEqual(expect.any(String));
  });
});

describe("PATCH /users/:id/role", () => {
  test("mengubah role dicatat beserta siapa dan kapan", async () => {
    const [[{ id }]] = await sequelize.query(`SELECT id FROM "Users" WHERE email='citra@kosanmantan.id'`);
    const res = await request(app).patch(`/users/${id}/role`).set(auth(admin)).send({ role: "staff_operasional" });
    expect([res.status, res.body.role]).toEqual([200, "staff_operasional"]);
    const riwayat = (await request(app).get("/riwayat-role").set(auth(admin))).body;
    expect(riwayat[0]).toMatchObject({ id_pengguna: id, role_lama: "kasir", role_baru: "staff_operasional", diubahOleh: "Admin Kafe" });
    expect(new Date(riwayat[0].waktu).getTime()).toBeGreaterThan(Date.now() - 60000);
    // Jabatan ikut role baru (admin masih bisa mengubahnya lewat Kelola Pengguna).
    expect(res.body.jabatan).toBe("Staff Operasional");
    const balik = await request(app).patch(`/users/${id}/role`).set(auth(admin)).send({ role: "kasir" });
    expect(balik.body.jabatan).toBe("Kasir");
  });

  test("role baru langsung berlaku untuk token yang sudah ada", async () => {
    const [[{ id }]] = await sequelize.query(`SELECT id FROM "Users" WHERE email='andi@kosanmantan.id'`);
    await request(app).patch(`/users/${id}/role`).set(auth(admin)).send({ role: "admin" });
    expect((await request(app).get("/users").set(auth(kasir))).status).toBe(200);
    await request(app).patch(`/users/${id}/role`).set(auth(admin)).send({ role: "kasir" });
    expect((await request(app).get("/users").set(auth(kasir))).status).toBe(403);
  });

  test("admin terakhir tidak boleh diturunkan → 400", async () => {
    const res = await request(app).patch("/users/1/role").set(auth(admin)).send({ role: "kasir" });
    expect([res.status, res.body.message]).toEqual([400, "Minimal harus ada satu admin aktif"]);
  });

  test("role customer tidak diatur lewat hak akses → 400", async () => {
    const [[{ id }]] = await sequelize.query(`SELECT id FROM "Users" WHERE email='rizky@gmail.com'`);
    const res = await request(app).patch(`/users/${id}/role`).set(auth(admin)).send({ role: "kasir" });
    expect([res.status, res.body.message]).toEqual([400, "Role customer tidak dapat diubah"]);
  });

  test("nilai role tidak dikenal → 400", async () => {
    const res = await request(app).patch("/users/2/role").set(auth(admin)).send({ role: "superadmin" });
    expect(res.status).toBe(400);
  });
});
