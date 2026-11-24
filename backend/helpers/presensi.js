const MENIT_PER_DENDA = 15;
const DENDA_PER_BLOK = 5000;
const JADWAL_BAWAAN = "08:00:00";
const WIB = 7 * 3600 * 1000;

const hitungDenda = (menit) => (menit > 0 ? Math.ceil(menit / MENIT_PER_DENDA) * DENDA_PER_BLOK : 0);

const detik = (jam) => {
  const [h, m, s = 0] = String(jam).split(":").map(Number);
  return h * 3600 + m * 60 + s;
};

// Menit terlambat, dibulatkan ke bawah; datang lebih awal = 0.
const menitTerlambat = (jamMasuk, jadwal) => Math.max(0, Math.floor((detik(jamMasuk) - detik(jadwal)) / 60));

// Tanggal & jam WIB (UTC+7) dari sebuah Date.
function bagianWib(date) {
  const iso = new Date(date.getTime() + WIB).toISOString();
  return { tanggal: iso.slice(0, 10), jam: iso.slice(11, 19) };
}

const KETERANGAN_LIBUR = ["izin", "sakit"];

// Jadwal satu hari: baris jadwal_shift (libur/izin/sakit atau jam masuk) menang; tanpa baris → jam default karyawan.
function jadwalHari(jamDefault, baris) {
  if (baris?.libur) return { jam_masuk: null, libur: true, keterangan: baris.keterangan || null };
  if (baris?.jam_masuk) return { jam_masuk: baris.jam_masuk, libur: false, keterangan: null };
  return { jam_masuk: jamDefault || JADWAL_BAWAAN, libur: false, keterangan: null };
}

// Kolom presensi yang bergantung pada jadwal hari itu. Bila admin mengubah hari yang sudah diabsen menjadi
// libur/izin/sakit, absennya tetap tercatat tanpa denda dan ditandai di luar jadwal.
function nilaiPresensi(jamMasuk, jadwal) {
  if (jadwal.libur) return { jam_masuk_jadwal: null, di_luar_jadwal: true, menit_terlambat: 0, denda: 0 };
  const menit = menitTerlambat(jamMasuk, jadwal.jam_masuk);
  return { jam_masuk_jadwal: jadwal.jam_masuk, di_luar_jadwal: false, menit_terlambat: menit, denda: hitungDenda(menit) };
}

// Tanggal YYYY-MM-DD digeser n hari.
function geserTanggal(tanggal, n) {
  const d = new Date(`${tanggal}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// Senin dari minggu yang memuat tanggal itu (minggu Senin–Minggu).
function seninDari(tanggal) {
  const hari = new Date(`${tanggal}T00:00:00Z`).getUTCDay();
  return geserTanggal(tanggal, hari === 0 ? -6 : 1 - hari);
}

function tanggalValid(t) {
  if (typeof t !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(t)) return false;
  const d = new Date(`${t}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === t;
}

module.exports = {
  MENIT_PER_DENDA,
  DENDA_PER_BLOK,
  JADWAL_BAWAAN,
  KETERANGAN_LIBUR,
  hitungDenda,
  menitTerlambat,
  bagianWib,
  jadwalHari,
  nilaiPresensi,
  geserTanggal,
  seninDari,
  tanggalValid,
};
