"use strict";

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn("Users", "isActive", {
      type: Sequelize.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    });
    await queryInterface.addColumn("Cuisines", "isAvailable", {
      type: Sequelize.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    });
    await queryInterface.changeColumn("Cuisines", "authorId", {
      type: Sequelize.INTEGER,
      allowNull: true,
      references: { model: "Users", key: "id" },
    });
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.changeColumn("Cuisines", "authorId", {
      type: Sequelize.INTEGER,
      allowNull: false,
      references: { model: "Users", key: "id" },
    });
    await queryInterface.removeColumn("Cuisines", "isAvailable");
    await queryInterface.removeColumn("Users", "isActive");
  },
};
