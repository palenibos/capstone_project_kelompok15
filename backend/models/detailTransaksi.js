"use strict";
const { Model } = require("sequelize");

module.exports = (sequelize, DataTypes) => {
  class DetailTransaksi extends Model {
    static associate(models) {
      DetailTransaksi.belongsTo(models.Transaksi, { foreignKey: "id_transaksi" });
      DetailTransaksi.belongsTo(models.Cuisine, { foreignKey: "id_menu" });
    }
  }
  DetailTransaksi.init(
    {
      id_detail: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
      id_transaksi: { type: DataTypes.INTEGER, allowNull: false },
      id_menu: { type: DataTypes.INTEGER, allowNull: false },
      jumlah: { type: DataTypes.INTEGER, allowNull: false },
      harga_satuan: { type: DataTypes.INTEGER, allowNull: false },
      subtotal: { type: DataTypes.INTEGER, allowNull: false },
      catatan_item: { type: DataTypes.STRING },
    },
    { sequelize, modelName: "DetailTransaksi", tableName: "detail_transaksi" }
  );
  return DetailTransaksi;
};
