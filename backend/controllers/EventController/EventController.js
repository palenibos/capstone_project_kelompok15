const { Op } = require("sequelize");
const { Event } = require("../../models");
const { tanggalValid } = require("../../helpers/presensi");

// Model forecasting memakai ada/tidaknya event pada suatu hari (belum membedakan jenisnya); jenis untuk informasi admin.
const JENIS = ["Live Music", "Promo", "Guest Star", "Hari Libur", "Lainnya"];

const salah = (message) => ({ name: "BadRequest", message });
const rapikan = (v) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ") : v);

function validasi(body = {}) {
  const nama = rapikan(body.nama_event);
  if (!nama) throw salah("Nama event wajib diisi");
  if (nama.length > 100) throw salah("Nama event maksimal 100 karakter");
  if (!JENIS.includes(body.jenis_event)) throw salah(`Jenis event harus salah satu dari: ${JENIS.join(", ")}`);
  if (!tanggalValid(body.tanggal)) throw salah("Format tanggal harus YYYY-MM-DD");
  const keterangan = typeof body.keterangan === "string" ? body.keterangan.trim() : "";
  if (keterangan.length > 500) throw salah("Keterangan maksimal 500 karakter");
  return { nama_event: nama, jenis_event: body.jenis_event, tanggal: body.tanggal, keterangan: keterangan || null };
}

const bentuk = (e) => ({ id_event: e.id_event, nama_event: e.nama_event, jenis_event: e.jenis_event, tanggal: e.tanggal, keterangan: e.keterangan });

async function cari(id) {
  const event = /^\d+$/.test(id) ? await Event.findByPk(Number(id)) : null;
  if (!event) throw { name: "NotFound", message: "Event tidak ditemukan" };
  return event;
}

class EventController {
  // GET /event?mulai=YYYY-MM-DD&selesai=YYYY-MM-DD (keduanya opsional)
  static async daftar(req, res, next) {
    try {
      const { mulai, selesai } = req.query;
      for (const t of [mulai, selesai]) if (t !== undefined && !tanggalValid(t)) throw salah("Format tanggal harus YYYY-MM-DD");
      if (mulai && selesai && mulai > selesai) throw salah("Tanggal mulai harus sebelum tanggal selesai");
      const tanggal = {};
      if (mulai) tanggal[Op.gte] = mulai;
      if (selesai) tanggal[Op.lte] = selesai;
      const event = await Event.findAll({
        where: mulai || selesai ? { tanggal } : {},
        order: [["tanggal", "ASC"], ["id_event", "ASC"]],
      });
      res.status(200).json(event.map(bentuk));
    } catch (error) {
      next(error);
    }
  }

  static async tambah(req, res, next) {
    try {
      const event = await Event.create(validasi(req.body));
      res.status(201).json({ message: "Event ditambahkan", event: bentuk(event) });
    } catch (error) {
      next(error);
    }
  }

  static async ubah(req, res, next) {
    try {
      const event = await cari(req.params.id);
      await event.update(validasi(req.body));
      res.status(200).json({ message: "Event diperbarui", event: bentuk(event) });
    } catch (error) {
      next(error);
    }
  }

  // Hasil forecasting yang menunjuk event ini tetap ada, penanda event-nya dikosongkan (ON DELETE SET NULL).
  static async hapus(req, res, next) {
    try {
      const event = await cari(req.params.id);
      await event.destroy();
      res.status(200).json({ message: "Event dihapus" });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = EventController;
module.exports.JENIS = JENIS;
