'use strict';
const { hashPassword } = require('../helpers/bcrypt'); // Sesuaikan dengan helper bcrypt kamu

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.bulkInsert('Users', [
      {
        username: 'admin',
        email: 'admin@mail.com',
        password: hashPassword('12345'), // Atau String password ter-hash
        role: 'Admin',
        phoneNumber: '08123456789',
        address: 'Jakarta',
        createdAt: new Date(),
        updatedAt: new Date()
      }
    ], {});
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.bulkDelete('Users', null, {});
  }
};