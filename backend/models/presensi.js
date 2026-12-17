"use strict";
const { Model } = require("sequelize");

module.exports = (sequelize, DataTypes) => {
  class Presensi extends Model {
    static associate(models) {
      Presensi.belongsTo(models.Karyawan, { foreignKey: "id_karyawan" });
    }
  }
  Presensi.init(
    {
      id_presensi: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
      id_karyawan: { type: DataTypes.INTEGER, allowNull: false },
      tanggal: { type: DataTypes.DATEONLY, allowNull: false },
      jam_masuk: { type: DataTypes.TIME },
      jam_pulang: { type: DataTypes.TIME },
      menit_terlambat: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      denda: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      jam_masuk_jadwal: { type: DataTypes.TIME },
      di_luar_jadwal: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    },
    { sequelize, modelName: "Presensi", tableName: "presensi" }
  );
  return Presensi;
};
