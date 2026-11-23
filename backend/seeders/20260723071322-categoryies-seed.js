'use strict';

let data = require('../data/categories.json').map(element => {
  delete element.id;
  element.createdAt = new Date();
  element.updatedAt = new Date();
  return element;
});

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.bulkInsert('Categories', data, {});
  }, 

  async down(queryInterface, Sequelize) {

  },
};