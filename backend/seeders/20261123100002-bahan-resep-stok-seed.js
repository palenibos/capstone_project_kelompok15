"use strict";

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface) {
    const q = queryInterface.sequelize;
    const sekarang = new Date();
    const bahan = require("../data/bahan_baku.json");

    await queryInterface.bulkInsert(
      "bahan_baku",
      bahan.map((b) => ({ ...b, status_aktif: true, createdAt: sekarang, updatedAt: sekarang }))
    );

    const [bahanRows] = await q.query(`SELECT id_bahan, nama_bahan FROM bahan_baku`);
    const [menuRows] = await q.query(`SELECT id, name FROM "Cuisines"`);
    const [[admin]] = await q.query(`SELECT id FROM "Users" WHERE role = 'admin' ORDER BY id LIMIT 1`);
    const idBahan = Object.fromEntries(bahanRows.map((r) => [r.nama_bahan, r.id_bahan]));
    const idMenu = Object.fromEntries(menuRows.map((r) => [r.name, r.id]));

    await queryInterface.bulkInsert(
      "resep",
      require("../data/resep.json").map((r) => ({
        id_menu: idMenu[r.menu],
        id_bahan: idBahan[r.bahan],
        jumlah_pakai: r.jumlah_pakai,
        createdAt: sekarang,
        updatedAt: sekarang,
      }))
    );

    await queryInterface.bulkInsert(
      "riwayat_stok",
      bahan.map((b) => ({
        id_bahan: idBahan[b.nama_bahan],
        id_transaksi: null,
        jenis_perubahan: "masuk",
        jumlah: b.stok_saat_ini,
        stok_sebelum: 0,
        stok_sesudah: b.stok_saat_ini,
        waktu: sekarang,
        keterangan: "Stok awal",
        id_pengguna: admin ? admin.id : null,
        createdAt: sekarang,
        updatedAt: sekarang,
      }))
    );
  },

  async down(queryInterface) {
    await queryInterface.bulkDelete("riwayat_stok", null, {});
    await queryInterface.bulkDelete("resep", null, {});
    await queryInterface.bulkDelete("bahan_baku", null, {});
  },
};
