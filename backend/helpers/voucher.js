const { Op } = require("sequelize");
const { PenukaranPoin, Reward, Pelanggan, User, Transaksi, sequelize } = require("../models");
const tanggalWib = require("./tanggalWib");

const normalKode = (k) => (typeof k === "string" ? k.trim().toUpperCase() : "");

// Voucher aktif yang reward-nya sudah lewat masa berlaku ditandai kedaluwarsa.
// Dijalankan di luar transaction agar perubahan status tetap tersimpan walau pesanan ditolak.
async function tandaiKedaluwarsa() {
  await sequelize.query(
    `UPDATE penukaran_poin SET status_penukaran = 'kedaluwarsa', "updatedAt" = now()
     WHERE status_penukaran = 'aktif'
       AND id_reward IN (SELECT id_reward FROM reward WHERE berlaku_hingga IS NOT NULL AND berlaku_hingga < :hariIni)`,
    { replacements: { hariIni: tanggalWib(0) } }
  );
}

// Memeriksa kode voucher untuk dipakai pada pesanan.
// mode "website": voucher harus milik id_pelanggan. mode "pos": bila id_pelanggan diisi (dari no HP) harus cocok.
async function validasiVoucher({ kode, id_pelanggan = null, subtotal, mode, kecualiTransaksi = null }, transaction) {
  const p = await PenukaranPoin.findOne({
    where: { kode_voucher: normalKode(kode) },
    include: [{ model: Reward }, { model: Pelanggan, include: [{ model: User, attributes: ["fullName", "username"] }] }],
    transaction,
  });
  const bukanMilik = p && id_pelanggan && p.id_pelanggan !== id_pelanggan;
  if (!p || (mode === "website" && bukanMilik)) throw { name: "BadRequest", message: "Voucher tidak ditemukan" };
  if (bukanMilik) throw { name: "BadRequest", message: "Voucher bukan milik customer ini" };
  if (p.status_penukaran === "terpakai") throw { name: "BadRequest", message: "Voucher sudah terpakai" };
  if (p.status_penukaran === "kedaluwarsa") throw { name: "BadRequest", message: "Voucher sudah kedaluwarsa" };
  if (p.Reward.jenis_reward === "event") throw { name: "BadRequest", message: "Voucher event tidak dapat dipakai sebagai potongan belanja" };

  const dipakai = await Transaksi.count({
    where: { id_penukaran: p.id_penukaran, status_pesanan: "menunggu_pembayaran", ...(kecualiTransaksi ? { id_transaksi: { [Op.ne]: kecualiTransaksi } } : {}) },
    transaction,
  });
  if (dipakai) throw { name: "BadRequest", message: "Voucher sedang dipakai pesanan lain" };

  return {
    penukaran: p,
    id_pelanggan: p.id_pelanggan,
    potongan: subtotal === undefined ? p.Reward.nilai_potongan : Math.min(p.Reward.nilai_potongan, subtotal),
    info: {
      kode_voucher: p.kode_voucher,
      nama_reward: p.Reward.nama_reward,
      jenis_reward: p.Reward.jenis_reward,
      nilai_potongan: p.Reward.nilai_potongan,
      berlaku_hingga: p.Reward.berlaku_hingga,
      pelanggan: { id_pelanggan: p.id_pelanggan, nama: p.Pelanggan?.User?.fullName || p.Pelanggan?.User?.username, no_hp: p.Pelanggan?.no_hp },
    },
  };
}

module.exports = { normalKode, tandaiKedaluwarsa, validasiVoucher };
