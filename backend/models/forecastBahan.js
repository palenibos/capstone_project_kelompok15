"use strict";
const { Model } = require("sequelize");

module.exports = (sequelize, DataTypes) => {
  class ForecastBahan extends Model {
    static associate(models) {
      ForecastBahan.belongsTo(models.HasilForecasting, { foreignKey: "id_forecast" });
      ForecastBahan.belongsTo(models.BahanBaku, { foreignKey: "id_bahan" });
    }
  }
  ForecastBahan.init(
    {
      id_forecast_bahan: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
      id_forecast: { type: DataTypes.INTEGER, allowNull: false },
      id_bahan: { type: DataTypes.INTEGER, allowNull: false },
      perkiraan_kebutuhan: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
    },
    { sequelize, modelName: "ForecastBahan", tableName: "forecast_bahan" }
  );
  return ForecastBahan;
};
