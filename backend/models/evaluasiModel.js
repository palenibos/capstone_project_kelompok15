"use strict";
const { Model } = require("sequelize");

// Diisi oleh service analitik (folder analytics/) setiap kali model dijalankan.
module.exports = (sequelize, DataTypes) => {
  class EvaluasiModel extends Model {}
  EvaluasiModel.init(
    {
      id_evaluasi: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
      model: { type: DataTypes.STRING(30), allowNull: false },
      algoritma: { type: DataTypes.STRING(60), allowNull: false },
      mae: { type: DataTypes.DECIMAL(14, 2), allowNull: false },
      rmse: { type: DataTypes.DECIMAL(14, 2), allowNull: false },
      mape: { type: DataTypes.DECIMAL(7, 2) },
      mape_pembanding: { type: DataTypes.DECIMAL(7, 2) },
      jumlah_latih: { type: DataTypes.INTEGER, allowNull: false },
      jumlah_uji: { type: DataTypes.INTEGER, allowNull: false },
      data_mulai: { type: DataTypes.DATEONLY, allowNull: false },
      data_selesai: { type: DataTypes.DATEONLY, allowNull: false },
      dibuat_pada: { type: DataTypes.DATE, allowNull: false },
    },
    { sequelize, modelName: "EvaluasiModel", tableName: "evaluasi_model" }
  );
  return EvaluasiModel;
};
