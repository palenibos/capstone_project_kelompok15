"use strict";
const { Model } = require("sequelize");

module.exports = (sequelize, DataTypes) => {
  class RiwayatRole extends Model {
    static associate(models) {
      RiwayatRole.belongsTo(models.User, { foreignKey: "id_pengguna", as: "pengguna" });
      RiwayatRole.belongsTo(models.User, { foreignKey: "diubah_oleh", as: "pengubah" });
    }
  }
  RiwayatRole.init(
    {
      id_riwayat_role: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
      id_pengguna: { type: DataTypes.INTEGER, allowNull: false },
      role_lama: { type: DataTypes.STRING, allowNull: false },
      role_baru: { type: DataTypes.STRING, allowNull: false },
      diubah_oleh: { type: DataTypes.INTEGER },
      waktu: { type: DataTypes.DATE, allowNull: false },
    },
    { sequelize, modelName: "RiwayatRole", tableName: "riwayat_role" }
  );
  return RiwayatRole;
};
