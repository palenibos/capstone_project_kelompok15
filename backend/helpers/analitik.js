// Pemanggil service analitik Python (folder analytics/) lewat HTTP.
const URL_BAWAAN = "http://localhost:8000";
const BATAS_WAKTU_BAWAAN = 120000; // melatih model biasanya beberapa detik; beri ruang untuk data besar

const gagal = (status, message) => ({ name: "LayananAnalitik", status, message });

async function jalankanAnalitik() {
  const alamat = `${(process.env.ANALYTICS_URL || URL_BAWAAN).replace(/\/+$/, "")}/run`;
  const batas = Number(process.env.ANALYTICS_TIMEOUT_MS) || BATAS_WAKTU_BAWAAN;
  let res;
  try {
    res = await fetch(alamat, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}", signal: AbortSignal.timeout(batas) });
  } catch (error) {
    if (error.name === "TimeoutError") throw gagal(504, "Service analitik terlalu lama merespons. Coba lagi beberapa saat lagi.");
    throw gagal(503, "Service analitik tidak aktif. Jalankan service di folder analytics terlebih dahulu.");
  }
  const isi = await res.json().catch(() => ({}));
  if (!res.ok) {
    const pesan = typeof isi.detail === "string" ? isi.detail : "Service analitik gagal memproses data";
    throw gagal(res.status >= 500 ? 502 : res.status, pesan);
  }
  return isi;
}

module.exports = { jalankanAnalitik };
