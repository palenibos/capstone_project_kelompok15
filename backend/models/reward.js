"use strict";
const { Model } = require("sequelize");

module.exports = (sequelize, DataTypes) => {
  class Reward extends Model {
    static associate(models) {
      Reward.hasMany(models.PenukaranPoin, { foreignKey: "id_reward" });
    }
  }
  Reward.init(
    {
      id_reward: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
      nama_reward: { type: DataTypes.STRING, allowNull: false },
      jenis_reward: { type: DataTypes.ENUM("voucher", "menu_gratis", "event"), allowNull: false },
      poin_dibutuhkan: { type: DataTypes.INTEGER, allowNull: false },
      nilai_potongan: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      kuota: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      berlaku_hingga: { type: DataTypes.DATEONLY },
      status_aktif: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    },
    { sequelize, modelName: "Reward", tableName: "reward" }
  );
  return Reward;
};
