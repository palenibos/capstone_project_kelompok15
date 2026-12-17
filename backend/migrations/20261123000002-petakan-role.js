"use strict";

// Memetakan isi role lama ke empat role baru. Aman dijalankan berulang kali.
/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.query(`
      UPDATE "Users" SET role = CASE
        WHEN role IN ('admin', 'kasir', 'staff_operasional', 'customer') THEN role
        WHEN role = 'Admin' THEN 'admin'
        WHEN role IN ('Staff', 'staff') THEN 'kasir'
        ELSE 'customer'
      END
    `);
  },

  async down() {
    // Pemetaan role tidak dapat dibalik.
  },
};
