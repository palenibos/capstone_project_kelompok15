'use strict';
/** @type {import('sequelize-cli').Migration} */

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('Cuisines', {
      id: {
        allowNull: false,
        autoIncrement: true,
        primaryKey: true,
        type: Sequelize.INTEGER
      },

      name: {
        type: Sequelize.STRING,
        allowNull: false,
        validate: {
          notNull: {
            args: true,
            msg: "name makanan tidak boleh kosong"
          },
          notEmpty: {
            args: true,
            msg: "name makanan tidak boleh kosong"
          },
        },
      },

      description: {
        type: Sequelize.STRING,
        allowNull: false,
        validate: {
          notNull: {
            args: true,
            msg: "description makanan tidak boleh kosong"
          },
          notEmpty: {
            args: true,
            msg: "description makanan tidak boleh kosong"
          },
        },
      },

      price: {
        type: Sequelize.INTEGER,
        allowNull: false,
        validate: {
          notNull: {
            args: true,
            msg: "price makanan tidak boleh kosong"
          },
          notEmpty: {
            args: true,
            msg: "price makanan tidak boleh kosong"
          },
        },
      },

      imgUrl: {
        type: Sequelize.STRING,
        allowNull: false,
        validate: {
          notNull: {
            args: true,
            msg: "imgUrl makanan tidak boleh kosong"
          },
          notEmpty: {
            args: true,
            msg: "imgUrl makanan tidak boleh kosong"
          },
        },
      },

      categoryId: {
        type: Sequelize.INTEGER,
        allowNull: false,
        validate: {
          notNull: {
            args: true,
            msg: "categoryId makanan tidak boleh kosong"
          },
          notEmpty: {
            args: true,
            msg: "categoryId makanan tidak boleh kosong"
          },
        },

        references: {
        model: 'Categories',
        key: 'id'
      },
      },
      

      authorId: {
        type: Sequelize.INTEGER,
        allowNull: false,
        validate: {
          notNull: {
            args: true,
            msg: "authorId makanan tidak boleh kosong"
          },
          notEmpty: {
            args: true,
            msg: "authorId makanan tidak boleh kosong"
          },
        },
      references: {
        model: 'Users',
        key: 'id'
      },

      },
      

      createdAt: {
        allowNull: false,
        type: Sequelize.DATE
      },

      updatedAt: {
        allowNull: false,
        type: Sequelize.DATE
      },
    });
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.dropTable('Cuisines');
  },
}; 