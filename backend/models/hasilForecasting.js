"use strict";
const { Model } = require("sequelize");

module.exports = (sequelize, DataTypes) => {
  class HasilForecasting extends Model {
    static associate(models) {
      HasilForecasting.belongsTo(models.Event, { foreignKey: "id_event" });
      HasilForecasting.hasMany(models.ForecastBahan, { foreignKey: "id_forecast" });
    }
  }
  HasilForecasting.init(
    {
      id_forecast: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
      id_event: { type: DataTypes.INTEGER },
      tanggal_prediksi: { type: DataTypes.DATEONLY, allowNull: false },
      perkiraan_transaksi: { type: DataTypes.INTEGER, allowNull: false },
      perkiraan_pendapatan: { type: DataTypes.INTEGER, allowNull: false },
      dibuat_pada: { type: DataTypes.DATE, allowNull: false },
    },
    { sequelize, modelName: "HasilForecasting", tableName: "hasil_forecasting" }
  );
  return HasilForecasting;
};
