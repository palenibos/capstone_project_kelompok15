"use strict";
const { Model } = require("sequelize");

module.exports = (sequelize, DataTypes) => {
  class Pelanggan extends Model {
    static associate(models) {
      Pelanggan.belongsTo(models.User, { foreignKey: "id_pengguna" });
      Pelanggan.hasMany(models.PenukaranPoin, { foreignKey: "id_pelanggan" });
      Pelanggan.hasMany(models.Transaksi, { foreignKey: "id_pelanggan" });
      Pelanggan.hasMany(models.RiwayatPoin, { foreignKey: "id_pelanggan" });
    }
  }
  Pelanggan.init(
    {
      id_pelanggan: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
      id_pengguna: { type: DataTypes.INTEGER, allowNull: false, unique: true },
      no_hp: { type: DataTypes.STRING },
      saldo_poin: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    },
    { sequelize, modelName: "Pelanggan", tableName: "pelanggan" }
  );
  return Pelanggan;
};
