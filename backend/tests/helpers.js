const request = require("supertest");
const app = require("../app");

async function tokenUntuk(identitas, password = "password123") {
  const res = await request(app).post("/login").send({ email: identitas, password });
  if (!res.body.access_token) throw new Error(`Login gagal untuk ${identitas}: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body.access_token;
}

const auth = (token) => ({ Authorization: `Bearer ${token}` });

module.exports = { app, request, tokenUntuk, auth };
