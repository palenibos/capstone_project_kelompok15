"use strict";
const { Model } = require("sequelize");

module.exports = (sequelize, DataTypes) => {
  class Resep extends Model {
    static associate(models) {
      Resep.belongsTo(models.Cuisine, { foreignKey: "id_menu" });
      Resep.belongsTo(models.BahanBaku, { foreignKey: "id_bahan" });
    }
  }
  Resep.init(
    {
      id_resep: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
      id_menu: { type: DataTypes.INTEGER, allowNull: false },
      id_bahan: { type: DataTypes.INTEGER, allowNull: false },
      jumlah_pakai: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
    },
    { sequelize, modelName: "Resep", tableName: "resep" }
  );
  return Resep;
};
