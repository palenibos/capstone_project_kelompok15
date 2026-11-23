'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {

    let data = require('../data/cuisine.json').map(element => {
      delete element.id;
      element.createdAt = new Date();
      element.updatedAt = new Date();
      return element;
    });

    await queryInterface.bulkInsert('Cuisines', data, {});
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.bulkDelete('Cuisines', null, {});
  },
};