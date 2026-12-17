// Alat bantu database online (mis. Neon untuk deploy Vercel). Hanya berjalan bila DATABASE_URL diisi,
// agar database lokal tidak tersentuh tanpa sengaja.
//   node scripts/databaseOnline.js cek        pastikan DATABASE_URL ada, tampilkan host tujuan
//   node scripts/databaseOnline.js kosongkan  hapus semua tabel dan tipe enum di schema public
const { Sequelize } = require("sequelize");

const KOSONGKAN = `
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE 'DROP TABLE IF EXISTS public.' || quote_ident(r.tablename) || ' CASCADE';
  END LOOP;
  FOR r IN SELECT t.typname FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace
           WHERE n.nspname = 'public' AND t.typtype = 'e' LOOP
    EXECUTE 'DROP TYPE IF EXISTS public.' || quote_ident(r.typname) || ' CASCADE';
  END LOOP;
END $$;`;

function hostTujuan(url) {
  try {
    return new URL(url).hostname;
  } catch {
    return "(alamat tidak terbaca)";
  }
}

async function main(perintah) {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("DATABASE_URL belum diisi. Isi dulu dengan alamat database online, lihat DEPLOY-VERCEL.md.");
    process.exit(1);
  }
  const config = require("../config/config.js")[process.env.NODE_ENV || "development"];
  if (!config.use_env_variable) {
    console.error(`NODE_ENV=${process.env.NODE_ENV} tidak memakai DATABASE_URL. Jalankan tanpa NODE_ENV=test.`);
    process.exit(1);
  }
  console.log(`Database tujuan: ${hostTujuan(url)}`);
  if (perintah === "cek") return;
  if (perintah !== "kosongkan") {
    console.error(`Perintah tidak dikenal: ${perintah}`);
    process.exit(1);
  }
  const sequelize = new Sequelize(url, config);
  try {
    await sequelize.query(KOSONGKAN);
    console.log("Semua tabel di database online dihapus.");
  } finally {
    await sequelize.close();
  }
}

main(process.argv[2]).catch((error) => {
  console.error(`Gagal: ${error.message}`);
  process.exit(1);
});
