const { Pelanggan, RiwayatPoin } = require("../models");

// Aturan poin loyalty: 1 poin untuk setiap Rp25.000 dari total yang dibayar (dibulatkan ke bawah).
const RUPIAH_PER_POIN = 25000;

const hitungPoin = (total) => Math.floor(Math.max(0, total) / RUPIAH_PER_POIN);

// Menambah poin pelanggan untuk transaksi yang baru dibayar. Mengembalikan jumlah poin.
async function tambahPoinTransaksi(t, transaction) {
  if (!t.id_pelanggan) return 0;
  const poin = hitungPoin(t.total);
  if (poin <= 0) return 0;
  const p = await Pelanggan.findByPk(t.id_pelanggan, { transaction, lock: transaction.LOCK.UPDATE });
  await p.update({ saldo_poin: p.saldo_poin + poin }, { transaction });
  await RiwayatPoin.create(
    { id_pelanggan: p.id_pelanggan, id_transaksi: t.id_transaksi, jenis_aktivitas: "transaksi", jumlah_poin: poin, keterangan: `Transaksi ${t.no_transaksi}`, tanggal: new Date() },
    { transaction }
  );
  return poin;
}

module.exports = { RUPIAH_PER_POIN, hitungPoin, tambahPoinTransaksi };
