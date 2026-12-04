const { execSync } = require("child_process");
const path = require("path");

// Membuat ulang database test dari kosong sebelum seluruh tes berjalan.
module.exports = async () => {
  const opsi = {
    cwd: path.join(__dirname, ".."),
    env: { ...process.env, NODE_ENV: "test", SEED_DAYS: "7", SUMBER_TRANSAKSI: "dummy" },
    stdio: "pipe",
  };
  try {
    execSync("npx sequelize-cli db:drop", opsi);
  } catch {
    // database test belum ada
  }
  for (const perintah of ["db:create", "db:migrate", "db:seed:all"]) {
    execSync(`npx sequelize-cli ${perintah}`, opsi);
  }
};
