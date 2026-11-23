"use strict";

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.addColumn("Users", "fullName", { type: Sequelize.STRING }, { transaction });
      await queryInterface.addIndex("Users", ["username"], { unique: true, name: "users_username_unik", transaction });
      await queryInterface.sequelize.query(`ALTER TABLE "Users" ALTER COLUMN role SET DEFAULT 'customer'`, { transaction });
      await queryInterface.createTable(
        "riwayat_role",
        {
          id_riwayat_role: { type: Sequelize.INTEGER, allowNull: false, autoIncrement: true, primaryKey: true },
          id_pengguna: { type: Sequelize.INTEGER, allowNull: false, references: { model: "Users", key: "id" }, onDelete: "CASCADE" },
          role_lama: { type: Sequelize.STRING, allowNull: false },
          role_baru: { type: Sequelize.STRING, allowNull: false },
          diubah_oleh: { type: Sequelize.INTEGER, references: { model: "Users", key: "id" }, onDelete: "SET NULL" },
          waktu: { type: Sequelize.DATE, allowNull: false },
          createdAt: { type: Sequelize.DATE, allowNull: false },
          updatedAt: { type: Sequelize.DATE, allowNull: false },
        },
        { transaction }
      );
    });
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.dropTable("riwayat_role", { transaction });
      await queryInterface.sequelize.query(`ALTER TABLE "Users" ALTER COLUMN role SET DEFAULT 'staff'`, { transaction });
      await queryInterface.removeIndex("Users", "users_username_unik", { transaction });
      await queryInterface.removeColumn("Users", "fullName", { transaction });
    });
  },
};
