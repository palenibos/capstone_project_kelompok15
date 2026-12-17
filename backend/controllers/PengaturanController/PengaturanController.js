const aturanAbsen = require("../../helpers/aturanAbsen");
const { cekAlamat, dalamJaringan, saranJaringan, ipKlien } = require("../../helpers/jaringan");

const MAKS_JARINGAN = 10;
const salah = (message) => ({ name: "BadRequest", message });

function tampilan(aturan, ip) {
  return {
    aktif: aturan.aktif,
    jaringan: aturan.jaringan,
    ip_kamu: ip,
    saran: saranJaringan(ip),
    ip_kamu_terdaftar: dalamJaringan(ip, aturan.jaringan.map((j) => j.alamat)),
  };
}

class PengaturanController {
  // GET /pengaturan/absen — aturan jaringan absen + IP perangkat admin saat ini
  static async absen(req, res, next) {
    try {
      res.status(200).json(tampilan(await aturanAbsen.ambil(), ipKlien(req)));
    } catch (error) {
      next(error);
    }
  }

  // PUT /pengaturan/absen — { aktif, jaringan: [{ alamat, nama }] }
  static async simpanAbsen(req, res, next) {
    try {
      const { aktif, jaringan } = req.body || {};
      if (typeof aktif !== "boolean") throw salah("Status pembatasan harus true atau false");
      if (!Array.isArray(jaringan)) throw salah("Daftar jaringan harus berupa list");
      if (jaringan.length > MAKS_JARINGAN) throw salah(`Maksimal ${MAKS_JARINGAN} jaringan`);
      const bersih = jaringan.map((j) => {
        if (!j || typeof j !== "object") throw salah("Data jaringan tidak valid");
        const nama = typeof j.nama === "string" ? j.nama.trim() : "";
        if (nama.length > 50) throw salah("Nama jaringan maksimal 50 karakter");
        return { alamat: cekAlamat(j.alamat), nama };
      });
      if (new Set(bersih.map((j) => j.alamat)).size !== bersih.length) throw salah("Alamat jaringan tidak boleh ganda");
      if (aktif && bersih.length === 0) throw salah("Tambahkan minimal satu jaringan kafe sebelum mengaktifkan pembatasan");

      const aturan = { aktif, jaringan: bersih };
      await aturanAbsen.simpan(aturan);
      res.status(200).json(tampilan(aturan, ipKlien(req)));
    } catch (error) {
      next(error);
    }
  }
}

module.exports = PengaturanController;
