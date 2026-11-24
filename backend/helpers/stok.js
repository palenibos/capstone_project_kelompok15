const { BahanBaku, RiwayatStok, sequelize } = require("../models");

const angka = (v) => (v === null || v === undefined ? v : Number(v));

// Status bahan: habis (0), menipis (<= minimum), aman.
function statusBahan(b) {
  const s = Number(b.stok_saat_ini);
  if (s <= 0) return "habis";
  if (s <= Number(b.stok_minimum)) return "menipis";
  return "aman";
}

function formatBahan(b, tambahan = {}) {
  return {
    id_bahan: b.id_bahan,
    nama_bahan: b.nama_bahan,
    kategori_bahan: b.kategori_bahan,
    satuan: b.satuan,
    stok_saat_ini: angka(b.stok_saat_ini),
    stok_minimum: angka(b.stok_minimum),
    status_aktif: b.status_aktif,
    status: statusBahan(b),
    ...tambahan,
  };
}

// Mengubah stok satu bahan dan mencatat riwayatnya. Harus dipanggil di dalam transaction.
// Isi `stokBaru` (nilai akhir) atau `selisih` (+/-). Stok tidak pernah di bawah 0.
async function ubahStok({ id_bahan, stokBaru, selisih, jenis, keterangan = null, id_pengguna = null, id_transaksi = null }, transaction) {
  const bahan = await BahanBaku.findByPk(id_bahan, { transaction, lock: transaction.LOCK.UPDATE });
  if (!bahan) throw { name: "BadRequest", message: "Bahan tidak ditemukan" };
  const sebelum = Number(bahan.stok_saat_ini);
  if (selisih !== undefined) stokBaru = Math.max(0, Math.round((sebelum + selisih) * 100) / 100);
  await bahan.update({ stok_saat_ini: stokBaru }, { transaction });
  await RiwayatStok.create(
    {
      id_bahan,
      id_transaksi,
      jenis_perubahan: jenis,
      jumlah: stokBaru - sebelum,
      stok_sebelum: sebelum,
      stok_sesudah: stokBaru,
      waktu: new Date(),
      keterangan,
      id_pengguna,
    },
    { transaction }
  );
  return bahan;
}

// Menu tersedia bila setiap bahan resepnya cukup untuk minimal satu porsi.
async function perbaruiKetersediaanMenu(transaction) {
  await sequelize.query(
    `UPDATE "Cuisines" c SET "isAvailable" = NOT EXISTS (
       SELECT 1 FROM resep r JOIN bahan_baku b ON b.id_bahan = r.id_bahan
       WHERE r.id_menu = c.id AND b.stok_saat_ini < r.jumlah_pakai
     )`,
    { transaction }
  );
}

// Mengurangi stok sesuai resep × jumlah untuk satu transaksi yang dibayar.
async function kurangiStokDariTransaksi(transaksi, id_pengguna, transaction) {
  const pakai = await sequelize.query(
    `SELECT r.id_bahan, sum(r.jumlah_pakai * d.jumlah) AS total
     FROM detail_transaksi d JOIN resep r ON r.id_menu = d.id_menu
     WHERE d.id_transaksi = :id GROUP BY r.id_bahan ORDER BY r.id_bahan`,
    { replacements: { id: transaksi.id_transaksi }, type: sequelize.QueryTypes.SELECT, transaction }
  );
  for (const p of pakai) {
    await ubahStok(
      {
        id_bahan: p.id_bahan,
        selisih: -Number(p.total),
        jenis: "keluar",
        keterangan: `Terjual ${transaksi.no_transaksi}`,
        id_pengguna,
        id_transaksi: transaksi.id_transaksi,
      },
      transaction
    );
  }
  await perbaruiKetersediaanMenu(transaction);
}

module.exports = { statusBahan, formatBahan, ubahStok, perbaruiKetersediaanMenu, kurangiStokDariTransaksi, angka };
