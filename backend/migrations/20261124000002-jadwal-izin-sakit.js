"use strict";

// Keterangan untuk hari tidak masuk: kosong = libur biasa, atau izin / sakit (diisi admin).
/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.addColumn("jadwal_shift", "keterangan", { type: Sequelize.STRING(10) }, { transaction });
      await queryInterface.sequelize.query(
        `ALTER TABLE jadwal_shift ADD CONSTRAINT jadwal_shift_keterangan CHECK (keterangan IS NULL OR (libur AND keterangan IN ('izin', 'sakit')))`,
        { transaction }
      );
    });
  },

  async down(queryInterface) {
    await queryInterface.removeColumn("jadwal_shift", "keterangan");
  },
};
