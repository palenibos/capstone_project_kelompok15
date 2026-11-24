// Aturan denda keterlambatan: Rp5.000 untuk setiap 15 menit, dibulatkan ke atas.
const MENIT_PER_DENDA = 15;
const DENDA_PER_BLOK = 5000;
const WIB = 7 * 3600 * 1000;

const hitungDenda = (menit) => (menit > 0 ? Math.ceil(menit / MENIT_PER_DENDA) * DENDA_PER_BLOK : 0);

const detik = (jam) => {
  const [h, m, s = 0] = String(jam).split(":").map(Number);
  return h * 3600 + m * 60 + s;
};

// Menit terlambat (dibulatkan ke bawah); datang lebih awal = 0.
const menitTerlambat = (jamMasuk, jadwal) => Math.max(0, Math.floor((detik(jamMasuk) - detik(jadwal)) / 60));

// Tanggal & jam WIB dari sebuah Date.
function bagianWib(date) {
  const iso = new Date(date.getTime() + WIB).toISOString();
  return { tanggal: iso.slice(0, 10), jam: iso.slice(11, 19) };
}

module.exports = { MENIT_PER_DENDA, DENDA_PER_BLOK, hitungDenda, menitTerlambat, bagianWib };
