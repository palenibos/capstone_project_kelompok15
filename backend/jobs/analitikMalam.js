// Pembaruan model analitik otomatis tiap malam (pukul 00.30 WIB, setelah kafe tutup 23.00/00.00 WIB),
// sehingga seluruh penjualan hari sebelumnya (termasuk transaksi malam akhir pekan) ikut dipakai
// dan prediksi dimulai hari berjalan (lihat permintaanRun di helpers/analitik.js).
const crypto = require("crypto");
const cron = require("node-cron");
const { jalankanAnalitik } = require("../helpers/analitik");

const JADWAL_BAWAAN = "30 0 * * *";

async function perbaruiMalam(log = console) {
  try {
    const hasil = await jalankanAnalitik();
    log.log(`[analitik] model diperbarui ${hasil.dibuat_pada}`);
    return true;
  } catch (error) {
    log.error(`[analitik] gagal memperbarui model: ${error.message}`);
    return false;
  }
}

// ANALYTICS_CRON: ekspresi cron dalam WIB (default 00.30), atau "off" untuk mematikan.
function jadwalkanAnalitik(jadwal = process.env.ANALYTICS_CRON || JADWAL_BAWAAN, log = console) {
  if (jadwal === "off") return null;
  if (!cron.validate(jadwal)) {
    log.warn(`[analitik] ANALYTICS_CRON tidak valid: ${jadwal}`);
    return null;
  }
  const tugas = cron.schedule(jadwal, () => perbaruiMalam(log), { timezone: "Asia/Jakarta", noOverlap: true, name: "analitik-malam" });
  log.log(`[analitik] pembaruan otomatis terjadwal: ${jadwal} (WIB)`);
  return tugas;
}

const samaPersis = (a, b) => {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

// Saat di-deploy ke Vercel, node-cron di atas tidak berjalan (server tidak hidup terus). Gantinya, Cron Job
// Vercel (backend/vercel.json) memanggil GET /jadwal/analitik-malam dengan header
// "Authorization: Bearer <CRON_SECRET>". Tanpa CRON_SECRET, alamat ini nonaktif.
async function rutePerbaruiMalam(req, res) {
  const rahasia = process.env.CRON_SECRET;
  if (!rahasia) return res.status(404).json({ message: "Alamat tidak ditemukan" });
  if (!samaPersis(req.get("authorization") || "", `Bearer ${rahasia}`)) {
    return res.status(401).json({ message: "Tidak berwenang" });
  }
  const berhasil = await perbaruiMalam();
  res.status(berhasil ? 200 : 502).json({ message: berhasil ? "Model analitik diperbarui" : "Gagal memperbarui model analitik" });
}

module.exports = { perbaruiMalam, jadwalkanAnalitik, rutePerbaruiMalam };
