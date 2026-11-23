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
