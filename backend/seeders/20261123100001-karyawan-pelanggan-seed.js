"use strict";

async function idPenggunaPerEmail(queryInterface) {
  const [rows] = await queryInterface.sequelize.query(`SELECT id, email FROM "Users"`);
  return Object.fromEntries(rows.map((r) => [r.email, r.id]));
}

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface) {
    const id = await idPenggunaPerEmail(queryInterface);
    const sekarang = new Date();
    await queryInterface.bulkInsert(
      "karyawan",
      require("../data/karyawan.json").map((k) => ({
        id_pengguna: id[k.email],
        jabatan: k.jabatan,
        jam_masuk_jadwal: k.jam_masuk_jadwal,
        createdAt: sekarang,
        updatedAt: sekarang,
      }))
    );
    await queryInterface.bulkInsert(
      "pelanggan",
      require("../data/pelanggan.json").map((p) => ({
        id_pengguna: id[p.email],
        no_hp: p.no_hp,
        saldo_poin: 0,
        createdAt: sekarang,
        updatedAt: sekarang,
      }))
    );
  },

  async down(queryInterface) {
    await queryInterface.bulkDelete("pelanggan", null, {});
    await queryInterface.bulkDelete("karyawan", null, {});
  },
};
