"use strict";

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn("Users", "isActive", {
      type: Sequelize.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    });
    await queryInterface.addColumn("Cuisines", "isAvailable", {
      type: Sequelize.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    });
    // changeColumn dengan `references` di Postgres tidak menghapus NOT NULL dan menambah FK ganda,
    // jadi cukup ubah nullability-nya saja.
    await queryInterface.sequelize.query('ALTER TABLE "Cuisines" ALTER COLUMN "authorId" DROP NOT NULL');
  },

  async down(queryInterface, Sequelize) {
    // Gagal bila sudah ada menu tanpa authorId; isi dulu sebelum membatalkan migration ini.
    await queryInterface.sequelize.query('ALTER TABLE "Cuisines" ALTER COLUMN "authorId" SET NOT NULL');
    await queryInterface.removeColumn("Cuisines", "isAvailable");
    await queryInterface.removeColumn("Users", "isActive");
  },
};
