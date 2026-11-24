"use strict";
const { Model } = require("sequelize");

module.exports = (sequelize, DataTypes) => {
  class Karyawan extends Model {
    static associate(models) {
      Karyawan.belongsTo(models.User, { foreignKey: "id_pengguna" });
      Karyawan.hasMany(models.Presensi, { foreignKey: "id_karyawan" });
      Karyawan.hasMany(models.JadwalShift, { foreignKey: "id_karyawan" });
      Karyawan.hasMany(models.Transaksi, { foreignKey: "id_karyawan" });
    }
  }
  Karyawan.init(
    {
      id_karyawan: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
      id_pengguna: { type: DataTypes.INTEGER, allowNull: false, unique: true },
      jabatan: { type: DataTypes.STRING },
      jam_masuk_jadwal: { type: DataTypes.TIME },
    },
    { sequelize, modelName: "Karyawan", tableName: "karyawan" }
  );
  return Karyawan;
};
