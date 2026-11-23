'use strict';

const {hashPassword} = require('../helpers/bcrypt')


/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up (queryInterface, Sequelize) {
    /**
     * Add seed commands here.
     *
     * Example:
     * await queryInterface.bulkInsert('People', [{
     *   name: 'John Doe',
     *   isBetaMember: false
     * }], {});
    */
let data = require('../data/users.json').map(element => {
  delete element.id
  element.password = hashPassword(element.password)
  element.createdAt = new Date()
  element.updatedAt = new Date()
  return element;
})
await queryInterface.bulkInsert('Users', data, {})
  },

  async down (queryInterface, Sequelize) {
    /**
     * Add commands to revert seed here.
     *
     * Example:
     *await queryInterface.bulkDelete('People', null, {}); 
     */
    await queryInterface.bulkDelete('Users', null, {}); 
  }
};
