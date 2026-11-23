"use strict";
const { Model } = require("sequelize");

module.exports = (sequelize, DataTypes) => {
  class PenukaranPoin extends Model {
    static associate(models) {
      PenukaranPoin.belongsTo(models.Pelanggan, { foreignKey: "id_pelanggan" });
      PenukaranPoin.belongsTo(models.Reward, { foreignKey: "id_reward" });
      PenukaranPoin.hasMany(models.Transaksi, { foreignKey: "id_penukaran" });
    }
  }
  PenukaranPoin.init(
    {
      id_penukaran: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
      id_pelanggan: { type: DataTypes.INTEGER, allowNull: false },
      id_reward: { type: DataTypes.INTEGER, allowNull: false },
      kode_voucher: { type: DataTypes.STRING, allowNull: false, unique: true },
      poin_digunakan: { type: DataTypes.INTEGER, allowNull: false },
      waktu_tukar: { type: DataTypes.DATE, allowNull: false },
      status_penukaran: { type: DataTypes.ENUM("aktif", "terpakai", "kedaluwarsa"), allowNull: false, defaultValue: "aktif" },
    },
    { sequelize, modelName: "PenukaranPoin", tableName: "penukaran_poin" }
  );
  return PenukaranPoin;
};
