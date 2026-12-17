"use strict";

// Kasir mencari customer lewat nomor HP (untuk poin), jadi nomor HP pelanggan harus baku
// (08xxxxxxxxxx) dan tidak boleh dipakai dua customer.
/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface) {
    const q = (sql) => queryInterface.sequelize.query(sql);
    await q(`UPDATE pelanggan SET no_hp = regexp_replace(no_hp, '[[:space:].()-]', '', 'g') WHERE no_hp IS NOT NULL`);
    await q(`UPDATE pelanggan SET no_hp = '0' || substr(no_hp, 4) WHERE no_hp LIKE '+62%'`);
    await q(`UPDATE pelanggan SET no_hp = '0' || substr(no_hp, 3) WHERE no_hp LIKE '62%'`);
    await q(`UPDATE pelanggan SET no_hp = NULL WHERE no_hp = ''`);
    const [ganda] = await q(`SELECT no_hp FROM pelanggan WHERE no_hp IS NOT NULL GROUP BY no_hp HAVING count(*) > 1 ORDER BY no_hp`);
    if (ganda.length) {
      throw new Error(`Nomor HP berikut dipakai lebih dari satu customer: ${ganda.map((g) => g.no_hp).join(", ")}. Ubah atau kosongkan salah satunya di tabel pelanggan, lalu jalankan migrasi lagi.`);
    }
    await queryInterface.addIndex("pelanggan", ["no_hp"], { unique: true, name: "pelanggan_no_hp_unik" });
  },

  async down(queryInterface) {
    await queryInterface.removeIndex("pelanggan", "pelanggan_no_hp_unik");
  },
};
