// Penanganan error terpusat. Controller melempar { name, message? } dengan name:
// BadRequest (400), Unauthorized (401), Forbidden (403), NotFound (404).
// Pesan bila dua permintaan bersamaan sama-sama lolos cek unik dan ditolak index database.
const PESAN_UNIK = { email: "Email sudah terdaftar", username: "Username sudah dipakai", no_hp: "Nomor HP sudah terdaftar" };

const STATUS = {
  BadRequest: [400, "Permintaan tidak valid"],
  Unauthorized: [401, "Silakan login terlebih dahulu"],
  Forbidden: [403, "Anda tidak memiliki akses"],
  NotFound: [404, "Data tidak ditemukan"],
};

module.exports = function errorHandler(error, req, res, next) {
  if (STATUS[error.name]) {
    const [status, pesanBawaan] = STATUS[error.name];
    return res.status(status).json({ message: error.message || pesanBawaan });
  }

  // Dari express.json(): body bukan JSON yang sah atau terlalu besar.
  if (error.type === "entity.parse.failed") return res.status(400).json({ message: "Format JSON tidak valid" });
  if (error.type === "entity.too.large") return res.status(413).json({ message: "Data yang dikirim terlalu besar" });

  // Service analitik (Python) membawa status sendiri: 4xx diteruskan, 502/503/504 bila service bermasalah.
  if (error.name === "LayananAnalitik") return res.status(error.status).json({ message: error.message });

  switch (error.name) {
    case "SequelizeUniqueConstraintError": {
      const kolom = Object.keys(error.fields || {}).find((k) => PESAN_UNIK[k]);
      return res.status(400).json({ message: kolom ? PESAN_UNIK[kolom] : error.errors[0].message });
    }
    case "SequelizeValidationError":
      return res.status(400).json({ message: error.errors[0].message });
    case "SequelizeForeignKeyConstraintError":
      return res.status(400).json({ message: "Data tidak dapat dihapus karena masih dipakai oleh data lain" });
    case "SequelizeDatabaseError":
      // Kelas 22 PostgreSQL = nilai tidak sah (bukan angka, angka terlalu besar, jam/tanggal salah, teks terlalu panjang).
      if (String(error.parent?.code).startsWith("22")) return res.status(400).json({ message: "Format data tidak valid" });
      break;
    case "TokenExpiredError":
      return res.status(401).json({ message: "Sesi berakhir, silakan login kembali" });
    case "JsonWebTokenError":
      return res.status(401).json({ message: "Token tidak valid" });
  }

  console.error(error);
  res.status(500).json({ message: "Terjadi kesalahan pada server" });
};
