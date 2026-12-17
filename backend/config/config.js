const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env"), quiet: true });

const {
  DB_USERNAME = "postgres",
  DB_PASSWORD = "",
  DB_NAME = "kosan_mantan_db",
  DB_HOST = "127.0.0.1",
  DB_PORT = "5432",
  DATABASE_URL,
} = process.env;

const dasar = {
  username: DB_USERNAME,
  password: DB_PASSWORD,
  host: DB_HOST,
  port: Number(DB_PORT),
  dialect: "postgres",
  // Dimuat langsung agar ikut terbawa saat backend di-deploy sebagai Vercel Function
  // (tanpa ini Vercel bisa gagal dengan "Please install pg package manually").
  dialectModule: require("pg"),
};

// Database online (mis. Neon lewat Vercel) memberi satu alamat lengkap di DATABASE_URL dan mewajibkan SSL.
// SSL dilewati untuk alamat lokal atau bila alamatnya memuat sslmode=disable.
function konfigurasiUrl(url) {
  const lokal = /@(localhost|127\.0\.0\.1)(:\d+)?\//.test(url) || /sslmode=disable/.test(url);
  return {
    dialect: "postgres",
    dialectModule: dasar.dialectModule,
    use_env_variable: "DATABASE_URL",
    dialectOptions: lokal ? {} : { ssl: { require: true, rejectUnauthorized: true } },
    logging: false,
    // Catat seeder yang sudah dijalankan agar `npm run db:online:siapkan` aman diulang tanpa data ganda.
    seederStorage: "sequelize",
  };
}

const online = DATABASE_URL ? konfigurasiUrl(DATABASE_URL) : null;

module.exports = {
  development: online || { ...dasar, database: DB_NAME },
  // Tes selalu memakai database lokal terpisah, tidak pernah DATABASE_URL.
  test: { ...dasar, database: `${DB_NAME}_test`, logging: false },
  // NODE_ENV=production (mis. di Vercel): pakai DATABASE_URL bila ada, tanpa log query.
  production: online || { ...dasar, database: DB_NAME, logging: false },
};
