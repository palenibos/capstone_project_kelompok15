const { Cuisine, Pelanggan, Transaksi, DetailTransaksi, sequelize } = require("../../models");

const STATUS_DIBAYAR = ["diproses", "siap_diambil", "selesai"];
const JENIS = ["dine_in", "take_away"];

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
      const items = Array.isArray(body.items) ? body.items : [];
      if (items.length === 0) throw { name: "BadRequest", message: "Keranjang masih kosong" };
      if (!JENIS.includes(body.jenis_pesanan)) throw { name: "BadRequest", message: "Jenis pesanan harus Makan di Tempat atau Bawa Pulang" };
      for (const it of items) {
        if (!Number.isInteger(it?.jumlah) || it.jumlah < 1 || it.jumlah > 20) {
          throw { name: "BadRequest", message: "Jumlah setiap menu 1 sampai 20" };
        }
      }

      const id = await sequelize.transaction(async (transaction) => {
        const ids = [...new Set(items.map((it) => Number(it.id_menu)))];
        const menu = await Cuisine.findAll({ where: { id: ids.filter(Number.isInteger) }, transaction });
        const perId = Object.fromEntries(menu.map((m) => [m.id, m]));

        const detail = items.map((it) => {
          const m = perId[Number(it.id_menu)];
          if (!m) throw { name: "BadRequest", message: "Menu tidak ditemukan" };
          if (!m.isAvailable) throw { name: "BadRequest", message: `${m.name} sedang habis` };
          const catatan = typeof it.catatan_item === "string" && it.catatan_item.trim() ? it.catatan_item.trim().slice(0, 120) : null;
          return { id_menu: m.id, jumlah: it.jumlah, harga_satuan: m.price, subtotal: m.price * it.jumlah, catatan_item: catatan };
        });

        const subtotal = detail.reduce((s, d) => s + d.subtotal, 0);
        const potongan = 0; // voucher menyusul (Prompt 6)
        const pajak = Math.round(0.1 * (subtotal - potongan));
        const pelanggan = await pelangganDari(req.user.id, transaction);
        const sekarang = new Date();

        // Nomor transaksi diturunkan dari id agar selalu unik dan berurutan.
        const t = await Transaksi.create(
          {
            no_transaksi: `TMP-${req.user.id}-${sekarang.getTime()}-${Math.random().toString(36).slice(2, 8)}`,
            id_pelanggan: pelanggan.id_pelanggan,
            tanggal_waktu: sekarang,
            sumber_pesanan: "website",
            jenis_pesanan: body.jenis_pesanan,
            status_pesanan: "menunggu_pembayaran",
            subtotal,
            potongan_voucher: potongan,
            pajak_pbjt: pajak,
            total: subtotal - potongan + pajak,
            catatan: typeof body.catatan === "string" && body.catatan.trim() ? body.catatan.trim().slice(0, 200) : null,
          },
          { transaction }
        );
        await t.update({ no_transaksi: `TRX-${String(t.id_transaksi).padStart(4, "0")}` }, { transaction });
        await DetailTransaksi.bulkCreate(detail.map((d) => ({ ...d, id_transaksi: t.id_transaksi })), { transaction });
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
