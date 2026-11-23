"use strict";
const { Model } = require("sequelize");

module.exports = (sequelize, DataTypes) => {
  class Pembayaran extends Model {
    static associate(models) {
      Pembayaran.belongsTo(models.Transaksi, { foreignKey: "id_transaksi" });
    }
  }
  Pembayaran.init(
    {
      id_pembayaran: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
      id_transaksi: { type: DataTypes.INTEGER, allowNull: false, unique: true },
      metode_pembayaran: { type: DataTypes.ENUM("tunai", "qris", "debit"), allowNull: false },
      nominal_bayar: { type: DataTypes.INTEGER, allowNull: false },
      kembalian: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      status_pembayaran: { type: DataTypes.STRING, allowNull: false, defaultValue: "lunas" },
      waktu_bayar: { type: DataTypes.DATE, allowNull: false },
    },
    { sequelize, modelName: "Pembayaran", tableName: "pembayaran" }
  );
  return Pembayaran;
};
