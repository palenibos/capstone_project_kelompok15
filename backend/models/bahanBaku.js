"use strict";
const { Model } = require("sequelize");

module.exports = (sequelize, DataTypes) => {
  class BahanBaku extends Model {
    static associate(models) {
      BahanBaku.hasMany(models.Resep, { foreignKey: "id_bahan" });
      BahanBaku.hasMany(models.RiwayatStok, { foreignKey: "id_bahan" });
      BahanBaku.hasMany(models.ForecastBahan, { foreignKey: "id_bahan" });
    }
  }
  BahanBaku.init(
    {
      id_bahan: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
      nama_bahan: { type: DataTypes.STRING, allowNull: false },
      kategori_bahan: { type: DataTypes.STRING },
      satuan: { type: DataTypes.STRING, allowNull: false },
      stok_saat_ini: { type: DataTypes.DECIMAL(12, 2), allowNull: false, defaultValue: 0 },
      stok_minimum: { type: DataTypes.DECIMAL(12, 2), allowNull: false, defaultValue: 0 },
      status_aktif: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    },
    { sequelize, modelName: "BahanBaku", tableName: "bahan_baku" }
  );
  return BahanBaku;
};
