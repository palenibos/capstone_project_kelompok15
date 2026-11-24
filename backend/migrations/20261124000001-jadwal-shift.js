"use strict";

// Jadwal shift per karyawan per tanggal (jam masuk atau libur), dan salinan jadwal di tiap baris
// presensi agar denda lama tidak berubah bila jam default karyawan diganti.
/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.createTable(
        "jadwal_shift",
        {
          id_jadwal: { type: Sequelize.INTEGER, allowNull: false, autoIncrement: true, primaryKey: true },
          id_karyawan: { type: Sequelize.INTEGER, allowNull: false, references: { model: "karyawan", key: "id_karyawan" }, onDelete: "CASCADE" },
          tanggal: { type: Sequelize.DATEONLY, allowNull: false },
          jam_masuk: { type: Sequelize.TIME },
          libur: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
          createdAt: { type: Sequelize.DATE, allowNull: false },
          updatedAt: { type: Sequelize.DATE, allowNull: false },
        },
        { transaction }
      );
      await queryInterface.addIndex("jadwal_shift", ["id_karyawan", "tanggal"], { unique: true, transaction });
      await queryInterface.sequelize.query(
        `ALTER TABLE jadwal_shift ADD CONSTRAINT jadwal_shift_isi CHECK (libur OR jam_masuk IS NOT NULL)`,
        { transaction }
      );
      await queryInterface.addColumn("presensi", "jam_masuk_jadwal", { type: Sequelize.TIME }, { transaction });
      await queryInterface.addColumn("presensi", "di_luar_jadwal", { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false }, { transaction });
      await queryInterface.sequelize.query(
        `UPDATE presensi p SET jam_masuk_jadwal = coalesce(k.jam_masuk_jadwal, '08:00:00') FROM karyawan k WHERE k.id_karyawan = p.id_karyawan`,
        { transaction }
      );
    });
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.removeColumn("presensi", "di_luar_jadwal", { transaction });
      await queryInterface.removeColumn("presensi", "jam_masuk_jadwal", { transaction });
      await queryInterface.dropTable("jadwal_shift", { transaction });
    });
  },
};
