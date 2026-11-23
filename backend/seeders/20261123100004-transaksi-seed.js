"use strict";
const generateTransaksi = require("../helpers/generateTransaksi");

const SEED = 20261123;
const BATCH = 1000;

async function sisipPerBatch(queryInterface, tabel, rows) {
  for (let i = 0; i < rows.length; i += BATCH) {
    await queryInterface.bulkInsert(tabel, rows.slice(i, i + BATCH));
  }
}

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface) {
    const q = queryInterface.sequelize;
    const [menu] = await q.query(`SELECT id, name, price FROM "Cuisines" ORDER BY id`);
    const [pelanggan] = await q.query(`SELECT id_pelanggan FROM pelanggan ORDER BY id_pelanggan`);
    const [kasir] = await q.query(
      `SELECT k.id_karyawan FROM karyawan k JOIN "Users" u ON u.id = k.id_pengguna WHERE u.role = 'kasir' ORDER BY k.id_karyawan`
    );
    const [event] = await q.query(`SELECT to_char(tanggal, 'YYYY-MM-DD') AS tanggal FROM event`);

    const { transaksi, detail, pembayaran } = generateTransaksi({
      hari: Number(process.env.SEED_DAYS || 90),
      acuan: new Date(),
      menu,
      pelangganIds: pelanggan.map((p) => p.id_pelanggan),
      kasirIds: kasir.map((k) => k.id_karyawan),
      tanggalEvent: event.map((e) => e.tanggal),
      seed: SEED,
    });

    const stempel = (rows) => rows.map((r) => ({ ...r, createdAt: r.createdAt ?? r.waktu_bayar, updatedAt: r.updatedAt ?? r.waktu_bayar }));
    const waktuTransaksi = Object.fromEntries(transaksi.map((t) => [t.id_transaksi, t.tanggal_waktu]));

    await sisipPerBatch(queryInterface, "transaksi", transaksi);
    await sisipPerBatch(
      queryInterface,
      "detail_transaksi",
      detail.map((d) => ({ ...d, createdAt: waktuTransaksi[d.id_transaksi], updatedAt: waktuTransaksi[d.id_transaksi] }))
    );
    await sisipPerBatch(queryInterface, "pembayaran", stempel(pembayaran));
    await q.query(
      `SELECT setval(pg_get_serial_sequence('transaksi', 'id_transaksi'), (SELECT MAX(id_transaksi) FROM transaksi))`
    );
  },

  async down(queryInterface) {
    await queryInterface.bulkDelete("pembayaran", null, {});
    await queryInterface.bulkDelete("detail_transaksi", null, {});
    await queryInterface.bulkDelete("transaksi", null, {});
  },
};
