"use strict";
const { Model } = require("sequelize");

module.exports = (sequelize, DataTypes) => {
  class RiwayatPoin extends Model {
    static associate(models) {
      RiwayatPoin.belongsTo(models.Pelanggan, { foreignKey: "id_pelanggan" });
      RiwayatPoin.belongsTo(models.Transaksi, { foreignKey: "id_transaksi" });
    }
  }
  RiwayatPoin.init(
    {
      id_riwayat_poin: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
      id_pelanggan: { type: DataTypes.INTEGER, allowNull: false },
      id_transaksi: { type: DataTypes.INTEGER },
      jenis_aktivitas: { type: DataTypes.ENUM("transaksi", "penukaran"), allowNull: false },
      jumlah_poin: { type: DataTypes.INTEGER, allowNull: false },
      keterangan: { type: DataTypes.STRING },
      tanggal: { type: DataTypes.DATE, allowNull: false },
    },
    { sequelize, modelName: "RiwayatPoin", tableName: "riwayat_poin" }
  );
  return RiwayatPoin;
};
