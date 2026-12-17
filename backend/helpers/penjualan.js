// Definisi penjualan yang dipakai bersama dashboard dan laporan, supaya angkanya selalu sama.

// Hanya transaksi yang sudah dibayar yang dihitung sebagai penjualan.
const DIBAYAR = `t.status_pesanan IN ('diproses', 'siap_diambil', 'selesai')`;
// Tanggal transaksi menurut jam WIB.
const TANGGAL = `(t.tanggal_waktu AT TIME ZONE 'Asia/Jakarta')::date`;
const JAM = `extract(hour FROM t.tanggal_waktu AT TIME ZONE 'Asia/Jakarta')::int`;

// Perubahan dalam persen (1 desimal). null bila pembandingnya nol.
const persen = (sekarang, sebelum) => (sebelum ? Math.round(((sekarang - sebelum) / sebelum) * 1000) / 10 : null);

module.exports = { DIBAYAR, TANGGAL, JAM, persen };
