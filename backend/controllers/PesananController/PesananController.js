const { Cuisine, Pelanggan, Transaksi, DetailTransaksi, sequelize } = require("../../models");
const { buatTransaksi } = require("../../helpers/transaksi");

const STATUS_DIBAYAR = ["diproses", "siap_diambil", "selesai"];

function formatPesanan(t) {
  return {
    id_transaksi: t.id_transaksi,
    no_transaksi: t.no_transaksi,
    tanggal_waktu: t.tanggal_waktu,
    sumber_pesanan: t.sumber_pesanan,
    jenis_pesanan: t.jenis_pesanan,
    status_pesanan: t.status_pesanan,
    subtotal: t.subtotal,
    potongan_voucher: t.potongan_voucher,
    pajak_pbjt: t.pajak_pbjt,
    total: t.total,
    catatan: t.catatan,
    items: (t.detail || []).map((d) => ({
      id_menu: d.id_menu,
      nama: d.Cuisine?.name,
      imgUrl: d.Cuisine?.imgUrl,
      jumlah: d.jumlah,
      harga_satuan: d.harga_satuan,
      subtotal: d.subtotal,
      catatan_item: d.catatan_item,
    })),
  };
}

const sertakanDetail = [{ model: DetailTransaksi, as: "detail", include: [{ model: Cuisine, attributes: ["name", "imgUrl"] }] }];

async function pelangganDari(userId, transaction) {
  const [p] = await Pelanggan.findOrCreate({ where: { id_pengguna: userId }, defaults: { saldo_poin: 0 }, transaction });
  return p;
}

class PesananController {
  // GET /menu/terlaris — 5 menu paling banyak terjual 7 hari terakhir (transaksi yang sudah dibayar).
  static async terlaris(req, res, next) {
    try {
      const rows = await sequelize.query(
        `SELECT c.id, c.name, c.price, c."imgUrl", c."isAvailable", cat.name AS kategori, SUM(d.jumlah)::int AS terjual
         FROM detail_transaksi d
         JOIN transaksi t ON t.id_transaksi = d.id_transaksi
         JOIN "Cuisines" c ON c.id = d.id_menu
         LEFT JOIN "Categories" cat ON cat.id = c."categoryId"
         WHERE t.status_pesanan IN (:status) AND t.tanggal_waktu >= now() - interval '7 days'
         GROUP BY c.id, cat.name
         ORDER BY terjual DESC, c.id
         LIMIT 5`,
        { replacements: { status: STATUS_DIBAYAR }, type: sequelize.QueryTypes.SELECT }
      );
      res.status(200).json(rows);
    } catch (error) {
      next(error);
    }
  }

  // POST /pesanan — { jenis_pesanan, catatan?, items: [{ id_menu, jumlah, catatan_item? }] }
  // Harga selalu diambil dari database; harga dari frontend diabaikan.
  static async buat(req, res, next) {
    try {
      const body = req.body ?? {};
      const id = await sequelize.transaction(async (transaction) => {
        const pelanggan = await pelangganDari(req.user.id, transaction);
        const t = await buatTransaksi(
          { items: body.items, jenis_pesanan: body.jenis_pesanan, sumber: "website", id_pelanggan: pelanggan.id_pelanggan, catatan: body.catatan },
          transaction
        );
        return t.id_transaksi;
      });
      const t = await Transaksi.findByPk(id, { include: sertakanDetail });
      res.status(201).json(formatPesanan(t));
    } catch (error) {
      next(error);
    }
  }

  // GET /pesanan/saya — 20 pesanan terakhir milik customer ini.
  static async milikSaya(req, res, next) {
    try {
      const pelanggan = await Pelanggan.findOne({ where: { id_pengguna: req.user.id } });
      if (!pelanggan) return res.status(200).json([]);
      const rows = await Transaksi.findAll({
        where: { id_pelanggan: pelanggan.id_pelanggan },
        include: sertakanDetail,
        order: [["tanggal_waktu", "DESC"], ["id_transaksi", "DESC"]],
        limit: 20,
      });
      res.status(200).json(rows.map(formatPesanan));
    } catch (error) {
      next(error);
    }
  }

  // GET /pesanan/:no — status satu pesanan (hanya pemiliknya).
  static async detail(req, res, next) {
    try {
      const pelanggan = await Pelanggan.findOne({ where: { id_pengguna: req.user.id } });
      const t = pelanggan
        ? await Transaksi.findOne({ where: { no_transaksi: req.params.no, id_pelanggan: pelanggan.id_pelanggan }, include: sertakanDetail })
        : null;
      if (!t) throw { name: "NotFound", message: "Pesanan tidak ditemukan" };
      res.status(200).json(formatPesanan(t));
    } catch (error) {
      next(error);
    }
  }
}

module.exports = PesananController;
