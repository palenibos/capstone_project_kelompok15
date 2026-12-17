const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env"), quiet: true });

const {
  DB_USERNAME = "postgres",
  DB_PASSWORD = "",
  DB_NAME = "kosan_mantan_db",
  DB_HOST = "127.0.0.1",
  DB_PORT = "5432",
} = process.env;

const dasar = {
  username: DB_USERNAME,
  password: DB_PASSWORD,
  host: DB_HOST,
  port: Number(DB_PORT),
  dialect: "postgres",
};

module.exports = {
  development: { ...dasar, database: DB_NAME },
  test: { ...dasar, database: `${DB_NAME}_test`, logging: false },
  // NODE_ENV=production (mis. saat di-hosting): database sama seperti development, tanpa log query.
  production: { ...dasar, database: DB_NAME, logging: false },
};
