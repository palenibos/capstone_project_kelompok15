// Pembaruan model analitik otomatis tiap malam (pukul 00.30 WIB, setelah kafe tutup 23.00/00.00 WIB),
// sehingga seluruh penjualan hari sebelumnya (termasuk transaksi malam akhir pekan) ikut dipakai
// dan prediksi dimulai hari berjalan (lihat permintaanRun di helpers/analitik.js).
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

module.exports = { perbaruiMalam, jadwalkanAnalitik };
