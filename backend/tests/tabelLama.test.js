const request = require("supertest");
const app = require("../app");
const { sequelize, User, Category, Cuisine } = require("../models");
const petakanRole = require("../migrations/20261123000002-petakan-role");
afterAll(() => sequelize.close());

test("11 pengguna dengan role baru: 1 admin, 2 kasir, 3 staff, 5 customer", async () => {
  const rows = await User.unscoped().findAll({ attributes: ["role"], raw: true });
  const hitung = (r) => rows.filter((x) => x.role === r).length;
  expect(rows).toHaveLength(11);
  expect([hitung("admin"), hitung("kasir"), hitung("staff_operasional"), hitung("customer")]).toEqual([1, 2, 3, 5]);
});

test("4 kategori dan 12 menu, semua tersedia", async () => {
  expect((await Category.findAll()).map((c) => c.name)).toEqual(["Espresso Based", "Manual Brew", "Artisan Coffee & Non-Coffee", "Camilan"]);
  const menu = await Cuisine.findAll();
  expect(menu).toHaveLength(12);
  expect(menu.every((m) => m.isAvailable === true)).toBe(true);
  expect(menu.find((m) => m.name === "Kopi Kenangan Mantan (Signature)").price).toBe(24000);
});

test("GET /menu membalas 12 menu", async () => {
  const res = await request(app).get("/menu");
  expect(res.status).toBe(200);
  expect(res.body).toHaveLength(12);
});

test("migration pemetaan role mengubah role lama", async () => {
  const qi = sequelize.getQueryInterface();
  const lama = ["Admin", "Staff", "User", "staff", "aneh"];
  for (const [i, role] of lama.entries()) {
    await sequelize.query(
      `INSERT INTO "Users"(username,email,password,role,"createdAt","updatedAt") VALUES ('l${i}','l${i}@x.id','x','${role}',now(),now())`
    );
  }
  await petakanRole.up(qi, sequelize.Sequelize);
  const [rows] = await sequelize.query(`SELECT email, role FROM "Users" WHERE email LIKE 'l_@x.id' ORDER BY email`);
  expect(rows.map((r) => r.role)).toEqual(["admin", "kasir", "customer", "kasir", "customer"]);
  await sequelize.query(`DELETE FROM "Users" WHERE email LIKE 'l_@x.id'`);
});
