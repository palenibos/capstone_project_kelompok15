"use strict";
const { Model } = require("sequelize");

module.exports = (sequelize, DataTypes) => {
  class JadwalShift extends Model {
    static associate(models) {
      JadwalShift.belongsTo(models.Karyawan, { foreignKey: "id_karyawan" });
    }
  }
  JadwalShift.init(
    {
      id_jadwal: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
      id_karyawan: { type: DataTypes.INTEGER, allowNull: false },
      tanggal: { type: DataTypes.DATEONLY, allowNull: false },
      jam_masuk: { type: DataTypes.TIME },
      libur: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
      keterangan: { type: DataTypes.STRING(10) }, // null = libur biasa, "izin", atau "sakit"
    },
    { sequelize, modelName: "JadwalShift", tableName: "jadwal_shift" }
  );
  return JadwalShift;
};
