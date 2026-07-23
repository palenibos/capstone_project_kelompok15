'use strict';
const {
  Model
} = require('sequelize');
module.exports = (sequelize, DataTypes) => {
  class Cuisine extends Model {
    /**
     * Helper method for defining associations.
     * This method is not a part of Sequelize lifecycle.
     * The `models/index` file will call this method automatically.
     */
    static associate(models) {
      // define association here
      Cuisine.belongsTo(models.User, {
        foreignKey: "authorId"
      });
      Cuisine.belongsTo(models.Category, {
        foreignKey: "CategoryId",  
      });
    }
  }
  Cuisine.init(
  {
    name:
    {
      type: DataTypes.STRING,
      allowNull: false,
      validate: {
        notnull  : {
          args: true,
          msg: "name makanan tidak boleh kosong"
        },
        notEmpty: {   
          args: true,
          msg: "name makanan tidak boleh kosong"
        }, 
        },  
    },


    description:
    {
      type: DataTypes.STRING,
      allowNull: false,
      validate: {
        notnull  : {
          args: true,
          msg: "description makanan tidak boleh kosong"
        },
        notEmpty: {   
          args: true,
          msg: "description makanan tidak boleh kosong"
        }, 
        },  
    },


    price:
    {
      type: DataTypes.INTEGER,
      allowNull: false,
      validate: {
        notnull  : {
          args: true,
          msg: "price makanan tidak boleh kosong"
        },
        notEmpty: {   
          args: true,
          msg: "price makanan tidak boleh kosong"
        }, 
        },  
    },

    imgUrl:
    {
      type: DataTypes.STRING,
      allowNull: false,
      validate: {
        notnull  : {
          args: true,
          msg: "imgUrl makanan tidak boleh kosong"
        },
        notEmpty: {   
          args: true,
          msg: "imgUrl makanan tidak boleh kosong"
        }, 
        },  
    },
    
    CategoryId:
    {
      type: DataTypes.INTEGER,
      allowNull: false,
      validate: {
        notnull  : {
          args: true,
          msg: "CategoryId makanan tidak boleh kosong"
        },
        notEmpty: {   
          args: true,
          msg: "CategoryId makanan tidak boleh kosong"
        }, 
        },  
    },

    authorId:
    {
      type: DataTypes.INTEGER,
      allowNull: false,
      validate: {
        notnull  : {
          args: true,
          msg: "authorId makanan tidak boleh kosong"
        },
        notEmpty: {   
          args: true,
          msg: "authorId makanan tidak boleh kosong"
        }, 
        },  
    },
    
  }, {
    sequelize,
    modelName: 'Cuisine',
  });
  return Cuisine;
};