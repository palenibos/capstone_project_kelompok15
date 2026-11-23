"use strict";
const tanggalWib = require("../helpers/tanggalWib");

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface) {
    const sekarang = new Date();
    await queryInterface.bulkInsert(
      "reward",
      require("../data/reward.json").map(({ berlaku_hari, ...r }) => ({
        ...r,
        berlaku_hingga: tanggalWib(berlaku_hari),
        createdAt: sekarang,
        updatedAt: sekarang,
      }))
    );
    await queryInterface.bulkInsert(
      "event",
      require("../data/event.json").map(({ offset_hari, ...e }) => ({
        ...e,
        tanggal: tanggalWib(offset_hari),
        createdAt: sekarang,
        updatedAt: sekarang,
      }))
    );
  },

  async down(queryInterface) {
    await queryInterface.bulkDelete("event", null, {});
    await queryInterface.bulkDelete("reward", null, {});
  },
};
