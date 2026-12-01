"use strict";
const { Model } = require("sequelize");

module.exports = (sequelize, DataTypes) => {
  class Pengaturan extends Model {}
  Pengaturan.init(
    {
      kunci: { type: DataTypes.STRING(50), primaryKey: true },
      nilai: { type: DataTypes.JSONB, allowNull: false },
    },
    { sequelize, modelName: "Pengaturan", tableName: "pengaturan" }
  );
  return Pengaturan;
};
