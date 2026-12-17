"use strict";

// Hasil evaluasi model analitik (MAE, RMSE, MAPE pada data uji 20% terakhir) tiap kali model dijalankan.
/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable("evaluasi_model", {
      id_evaluasi: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true, allowNull: false },
      model: { type: Sequelize.STRING(30), allowNull: false },
      algoritma: { type: Sequelize.STRING(60), allowNull: false },
      mae: { type: Sequelize.DECIMAL(14, 2), allowNull: false },
      rmse: { type: Sequelize.DECIMAL(14, 2), allowNull: false },
      mape: { type: Sequelize.DECIMAL(7, 2) },
      jumlah_latih: { type: Sequelize.INTEGER, allowNull: false },
      jumlah_uji: { type: Sequelize.INTEGER, allowNull: false },
      data_mulai: { type: Sequelize.DATEONLY, allowNull: false },
      data_selesai: { type: Sequelize.DATEONLY, allowNull: false },
      dibuat_pada: { type: Sequelize.DATE, allowNull: false },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
    });
    await queryInterface.addConstraint("evaluasi_model", {
      type: "check",
      fields: ["model"],
      name: "evaluasi_model_jenis",
      where: { model: ["prediksi_menu", "forecast_transaksi", "forecast_pendapatan"] },
    });
    await queryInterface.addIndex("evaluasi_model", ["dibuat_pada"]);
  },

  async down(queryInterface) {
    await queryInterface.dropTable("evaluasi_model");
  },
};
