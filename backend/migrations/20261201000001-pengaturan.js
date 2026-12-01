"use strict";

// Pengaturan aplikasi berbentuk kunci → nilai (JSON), mis. aturan jaringan untuk absen.
/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable("pengaturan", {
      kunci: { type: Sequelize.STRING(50), allowNull: false, primaryKey: true },
      nilai: { type: Sequelize.JSONB, allowNull: false },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable("pengaturan");
  },
};
