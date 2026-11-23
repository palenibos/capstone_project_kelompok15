"use strict";
const { Model } = require("sequelize");

module.exports = (sequelize, DataTypes) => {
  class Event extends Model {
    static associate(models) {
      Event.hasMany(models.HasilForecasting, { foreignKey: "id_event" });
    }
  }
  Event.init(
    {
      id_event: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
      nama_event: { type: DataTypes.STRING, allowNull: false },
      jenis_event: { type: DataTypes.STRING },
      tanggal: { type: DataTypes.DATEONLY, allowNull: false },
      keterangan: { type: DataTypes.TEXT },
    },
    { sequelize, modelName: "Event", tableName: "event" }
  );
  return Event;
};
