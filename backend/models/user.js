"use strict";
const { Model } = require("sequelize");
const { hashPassword } = require("../helpers/bcrypt");

const ROLE = ["admin", "kasir", "staff_operasional", "customer"];

module.exports = (sequelize, DataTypes) => {
  class User extends Model {
    static associate(models) {
      User.hasMany(models.Cuisine, { foreignKey: "authorId" });
      User.hasOne(models.Karyawan, { foreignKey: "id_pengguna" });
      User.hasOne(models.Pelanggan, { foreignKey: "id_pengguna" });
      User.hasMany(models.RiwayatStok, { foreignKey: "id_pengguna" });
    }

    // Lapisan pengaman: password tidak pernah ikut terserialisasi ke JSON.
    toJSON() {
      const data = { ...this.get() };
      delete data.password;
      return data;
    }
  }

  User.init(
    {
      username: {
        type: DataTypes.STRING,
        unique: true,
      },
      fullName: DataTypes.STRING,
      email: {
        type: DataTypes.STRING,
        unique: true,
        allowNull: false,
        validate: {
          isEmail: { args: true, msg: "Format email tidak valid" },
          notNull: { args: true, msg: "Email wajib diisi" },
          notEmpty: { args: true, msg: "Email wajib diisi" },
        },
      },
      password: {
        type: DataTypes.STRING,
        allowNull: false,
        validate: {
          notNull: { args: true, msg: "Password wajib diisi" },
          notEmpty: { args: true, msg: "Password wajib diisi" },
        },
      },
      role: {
        type: DataTypes.STRING,
        defaultValue: "customer",
        validate: {
          isIn: { args: [ROLE], msg: "role tidak valid" },
        },
      },
      isActive: {
        type: DataTypes.BOOLEAN,
        defaultValue: true,
      },
      phoneNumber: DataTypes.STRING,
      address: DataTypes.STRING,
    },
    {
      sequelize,
      modelName: "User",
      defaultScope: {
        attributes: { exclude: ["password"] },
      },
      scopes: {
        withPassword: {
          attributes: { include: ["password"] },
        },
      },
      hooks: {
        beforeCreate: (user) => {
          user.password = hashPassword(user.password);
        },
        beforeUpdate: (user) => {
          if (user.changed("password")) user.password = hashPassword(user.password);
        },
      },
    }
  );
  return User;
};
