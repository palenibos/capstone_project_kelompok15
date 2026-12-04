// Penanganan error terpusat. Controller melempar { name, message? } dengan name:
// BadRequest (400), Unauthorized (401), Forbidden (403), NotFound (404).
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

  // Service analitik (Python) membawa status sendiri: 4xx diteruskan, 502/503/504 bila service bermasalah.
  if (error.name === "LayananAnalitik") return res.status(error.status).json({ message: error.message });

  switch (error.name) {
    case "SequelizeValidationError":
    case "SequelizeUniqueConstraintError":
      return res.status(400).json({ message: error.errors[0].message });
    case "SequelizeForeignKeyConstraintError":
      return res.status(400).json({ message: "Data tidak dapat dihapus karena masih dipakai oleh data lain" });
    case "JsonWebTokenError":
    case "TokenExpiredError":
      return res.status(401).json({ message: "Token tidak valid" });
  }

  console.error(error);
  res.status(500).json({ message: "Terjadi kesalahan pada server" });
};
