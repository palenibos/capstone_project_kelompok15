"use strict";

// Ganti foto menu bawaan (tautan Unsplash) dengan foto di frontend/public/foto-menu.
// Hanya baris yang masih memakai foto lama yang diubah; foto yang sudah diganti admin dibiarkan.
const FOTO = [
  // [nama menu, foto lama, foto baru]
  ["Kopi Susu Gula Aren", "https://images.unsplash.com/photo-1461023058943-07fcbe16d735?w=600", "/foto-menu/kopi-susu-gula-aren.jpg"],
  ["Caffe Latte", "https://images.unsplash.com/photo-1512568400610-62da28bc8a13?w=600", "/foto-menu/caffe-latte.jpg"],
  ["Americano", "https://images.unsplash.com/photo-1504630083234-14187a9df0f5?w=600", "/foto-menu/americano.jpg"],
  ["Es Kopi Pandan", "https://images.unsplash.com/photo-1717398804885-a6c22b3e5c2f?w=600", "/foto-menu/es-kopi-pandan.jpg"],
  ["Matcha Latte", "https://images.unsplash.com/photo-1766426910014-63a302fa137e?w=600", "/foto-menu/matcha-latte.jpg"],
  ["Red Velvet Latte", "https://images.unsplash.com/photo-1787099812023-c9636ca620dc?w=600", "/foto-menu/red-velvet-latte.jpg"],
  ["Croissant Butter", "https://images.unsplash.com/photo-1691480162735-9b91238080f6?w=600", "/foto-menu/croissant-butter.jpg"],
  ["Cookies Cokelat", "https://images.unsplash.com/photo-1598795012844-269d46d6a0f8?w=600", "/foto-menu/cookies-cokelat.jpg"],
];

const ganti = (queryInterface, daftar) =>
  queryInterface.sequelize.transaction(async (transaction) => {
    for (const [name, dari, ke] of daftar) {
      await queryInterface.sequelize.query(`UPDATE "Cuisines" SET "imgUrl" = :ke, "updatedAt" = now() WHERE name = :name AND "imgUrl" = :dari`, {
        replacements: { name, dari, ke },
        transaction,
      });
    }
  });

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface) {
    await ganti(queryInterface, FOTO);
  },

  async down(queryInterface) {
    await ganti(queryInterface, FOTO.map(([name, lama, baru]) => [name, baru, lama]));
  },
};
