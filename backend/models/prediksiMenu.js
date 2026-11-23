"use strict";
const { Model } = require("sequelize");

module.exports = (sequelize, DataTypes) => {
  class PrediksiMenu extends Model {
    static associate(models) {
      PrediksiMenu.belongsTo(models.Cuisine, { foreignKey: "id_menu" });
    }
  }
  PrediksiMenu.init(
    {
      id_prediksi: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
      id_menu: { type: DataTypes.INTEGER, allowNull: false },
      periode_mulai: { type: DataTypes.DATEONLY, allowNull: false },
      periode_selesai: { type: DataTypes.DATEONLY, allowNull: false },
      perkiraan_porsi: { type: DataTypes.INTEGER, allowNull: false },
      dibuat_pada: { type: DataTypes.DATE, allowNull: false },
    },
    { sequelize, modelName: "PrediksiMenu", tableName: "prediksi_menu" }
  );
  return PrediksiMenu;
};
