"use strict";

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn("evaluasi_model", "mape_pembanding", {
      type: Sequelize.DECIMAL(7, 2),
      allowNull: true,
    });
  },

  async down(queryInterface) {
    await queryInterface.removeColumn("evaluasi_model", "mape_pembanding");
  },
};
