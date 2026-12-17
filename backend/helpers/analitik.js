// Pemanggil service analitik Python (folder analytics/) lewat HTTP.
const waktu = require("./waktu");
const tanggalWib = require("./tanggalWib");

const JAM_TUTUP = 22; // kafe tutup 22.00 WIB
const URL_BAWAAN = "http://localhost:8000";
const BATAS_WAKTU_BAWAAN = 120000; // melatih model biasanya beberapa detik; beri ruang untuk data besar

const gagal = (status, message) => ({ name: "LayananAnalitik", status, message });

// Service memakai data sampai sehari sebelum `hari_ini` dan memprediksi mulai `hari_ini`.
// Sebelum kafe tutup, penjualan hari ini belum lengkap: biarkan service memakai hari ini (data sampai kemarin).
// Setelah tutup, penjualan hari ini sudah lengkap: kirim besok agar data hari ini ikut dipakai.
function permintaanRun(sekarang = waktu.sekarang()) {
  const jamWib = new Date(sekarang.getTime() + 7 * 3600 * 1000).getUTCHours();
  return jamWib >= JAM_TUTUP ? { hari_ini: tanggalWib(1, sekarang) } : {};
}

async function jalankanAnalitik() {
  const alamat = `${(process.env.ANALYTICS_URL || URL_BAWAAN).replace(/\/+$/, "")}/run`;
  const batas = Number(process.env.ANALYTICS_TIMEOUT_MS) || BATAS_WAKTU_BAWAAN;
  const headers = { "Content-Type": "application/json" };
  // Kunci bersama dengan service analitik (wajib bila service di-hosting, lihat DEPLOY-VERCEL.md).
  if (process.env.ANALYTICS_TOKEN) headers.Authorization = `Bearer ${process.env.ANALYTICS_TOKEN}`;
  let res;
  try {
    res = await fetch(alamat, { method: "POST", headers, body: JSON.stringify(permintaanRun()), signal: AbortSignal.timeout(batas) });
  } catch (error) {
    if (error.name === "TimeoutError") throw gagal(504, "Service analitik terlalu lama merespons. Coba lagi beberapa saat lagi.");
    throw gagal(503, "Service analitik tidak aktif. Jalankan service di folder analytics terlebih dahulu.");
  }
  const isi = await res.json().catch(() => ({}));
  if (res.status === 401 || res.status === 403) {
    // Jangan teruskan 401: frontend menganggapnya sesi login habis.
    throw gagal(502, "Service analitik menolak permintaan: ANALYTICS_TOKEN di backend dan di service analitik tidak sama.");
  }
  if (!res.ok) {
    const pesan = typeof isi.detail === "string" ? isi.detail : "Service analitik gagal memproses data";
    throw gagal(res.status >= 500 ? 502 : res.status, pesan);
  }
  return isi;
}

module.exports = { jalankanAnalitik, permintaanRun };
