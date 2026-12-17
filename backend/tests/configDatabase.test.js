const { execFileSync } = require("child_process");
const path = require("path");

// config.js membaca environment sekali saat dimuat, jadi tiap kasus diperiksa di proses Node terpisah.
function bacaConfig(env) {
  const kode = `const c = require(${JSON.stringify(path.join(__dirname, "..", "config", "config.js"))});
    const pilih = ({ use_env_variable, dialectOptions, seederStorage, database }) => ({ use_env_variable, dialectOptions, seederStorage, database });
    console.log(JSON.stringify({ development: pilih(c.development), test: pilih(c.test), production: pilih(c.production) }));`;
  const bersih = { ...process.env, DATABASE_URL: "" };
  delete bersih.DATABASE_URL;
  return JSON.parse(execFileSync(process.execPath, ["-e", kode], { env: { ...bersih, ...env } }).toString());
}

test("tanpa DATABASE_URL: database lokal dari DB_*", () => {
  const c = bacaConfig({ DB_NAME: "kosan_mantan_db" });
  expect(c.development.use_env_variable).toBeUndefined();
  expect(c.development.database).toBe("kosan_mantan_db");
  expect(c.production.database).toBe("kosan_mantan_db");
});

test("DATABASE_URL online: dipakai development dan production, wajib SSL, seeder dicatat", () => {
  const c = bacaConfig({ DATABASE_URL: "postgresql://u:p@ep-contoh-123.ap-southeast-1.aws.neon.tech/neondb?sslmode=require" });
  for (const env of ["development", "production"]) {
    expect(c[env].use_env_variable).toBe("DATABASE_URL");
    expect(c[env].dialectOptions).toEqual({ ssl: { require: true, rejectUnauthorized: true } });
    expect(c[env].seederStorage).toBe("sequelize");
  }
});

test("DATABASE_URL lokal atau sslmode=disable: tanpa SSL", () => {
  expect(bacaConfig({ DATABASE_URL: "postgresql://u:p@127.0.0.1:5432/kosan" }).production.dialectOptions).toEqual({});
  expect(bacaConfig({ DATABASE_URL: "postgresql://u:p@localhost/kosan" }).production.dialectOptions).toEqual({});
  expect(bacaConfig({ DATABASE_URL: "postgresql://u:p@db.contoh.id/kosan?sslmode=disable" }).production.dialectOptions).toEqual({});
});

test("tes tidak pernah memakai DATABASE_URL", () => {
  const c = bacaConfig({ DATABASE_URL: "postgresql://u:p@ep-contoh.neon.tech/neondb", DB_NAME: "kosan_mantan_db" });
  expect(c.test.use_env_variable).toBeUndefined();
  expect(c.test.database).toBe("kosan_mantan_db_test");
});
