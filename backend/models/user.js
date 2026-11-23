const {hashPassword} = require("../helpers/bcrypt");

('use strict');
const {
  Model
} = require('sequelize');
module.exports = (sequelize, DataTypes) => {
  class User extends Model {
    /**
     * Helper method for defining associations.
     * This method is not a part of Sequelize lifecycle.
     * The `models/index` file will call this method automatically.
     */
    static associate(models) {
      // define association here
      User.hasMany(models.Cuisine, {
        foreignKey: "authorId"
      });
      User.hasOne(models.Karyawan, { foreignKey: "id_pengguna" });
      User.hasOne(models.Pelanggan, { foreignKey: "id_pengguna" });
      User.hasMany(models.RiwayatStok, { foreignKey: "id_pengguna" });
    }
  }
  User.init(
    {
      username: DataTypes.STRING,
      email: {
        type: DataTypes.STRING,
        unique: true,
        allowNull: false, 
        validate: {
          isEmail: {
            args: true,
            msg: "harus dalam format email"
        },
          notNull  : {
            args: true,
            msg: "email tidak boleh kosong"
        },
          notEmpty: {
            args: true,
            msg: "email tidak boleh kosong"
        },     
      },
    },
    password: {
      type: DataTypes.STRING,
      allowNull: false,
      validate: {
        notNull: {
          args: true,
          msg: "password tidak boleh kosong"
        },
        notEmpty: {
          args: true,
          msg: "password tidak boleh kosong"
        },
        min: {
          args: 5,
          msg: "password minimal 5 karakter"
        }
      }
    },
    role: {
      type: DataTypes.STRING,
      defaultValue: "customer",
      validate: {
        isIn: {
          args: [["admin", "kasir", "staff_operasional", "customer"]],
          msg: "role tidak valid",
        },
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
    modelName: 'User',
    defaultScope: {
      attributes: { exclude: ["password"] },
    },
    scopes: {
      withPassword: {
        attributes: { include: ["password"] },
      },
    },
    hooks: {
      beforeCreate: (data) => {
        ((data.password = hashPassword(data.password)),
        (data.role = "kasir"));
      }
    }
  });
  return User;
};