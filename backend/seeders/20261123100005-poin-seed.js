"use strict";
const { RUPIAH_PER_POIN } = require("../helpers/poin");

// Poin dari transaksi contoh yang sudah dibayar dan punya pelanggan: 1 poin per Rp25.000.
/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface) {
    const q = queryInterface.sequelize;
    await q.query(
      `INSERT INTO riwayat_poin (id_pelanggan, id_transaksi, jenis_aktivitas, jumlah_poin, keterangan, tanggal, "createdAt", "updatedAt")
       SELECT t.id_pelanggan, t.id_transaksi, 'transaksi', floor(t.total / :rp)::int, 'Transaksi ' || t.no_transaksi, t.tanggal_waktu, t.tanggal_waktu, t.tanggal_waktu
       FROM transaksi t
       WHERE t.id_pelanggan IS NOT NULL AND t.status_pesanan IN ('diproses', 'siap_diambil', 'selesai') AND floor(t.total / :rp) > 0`,
      { replacements: { rp: RUPIAH_PER_POIN } }
    );
    await q.query(
      `UPDATE pelanggan p SET saldo_poin = coalesce((SELECT sum(jumlah_poin) FROM riwayat_poin r WHERE r.id_pelanggan = p.id_pelanggan), 0)`
    );
  },

  async down(queryInterface) {
    await queryInterface.bulkDelete("riwayat_poin", null, {});
    await queryInterface.sequelize.query(`UPDATE pelanggan SET saldo_poin = 0`);
  },
};
