"use strict";
const { Model } = require("sequelize");

module.exports = (sequelize, DataTypes) => {
  class RiwayatStok extends Model {
    static associate(models) {
      RiwayatStok.belongsTo(models.BahanBaku, { foreignKey: "id_bahan" });
      RiwayatStok.belongsTo(models.Transaksi, { foreignKey: "id_transaksi" });
      RiwayatStok.belongsTo(models.User, { foreignKey: "id_pengguna" });
    }
  }
  RiwayatStok.init(
    {
      id_riwayat_stok: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
      id_bahan: { type: DataTypes.INTEGER, allowNull: false },
      id_transaksi: { type: DataTypes.INTEGER },
      jenis_perubahan: { type: DataTypes.ENUM("masuk", "keluar", "opname"), allowNull: false },
      jumlah: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
      stok_sebelum: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
      stok_sesudah: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
      waktu: { type: DataTypes.DATE, allowNull: false },
      keterangan: { type: DataTypes.STRING },
      id_pengguna: { type: DataTypes.INTEGER },
    },
    { sequelize, modelName: "RiwayatStok", tableName: "riwayat_stok" }
  );
  return RiwayatStok;
};
