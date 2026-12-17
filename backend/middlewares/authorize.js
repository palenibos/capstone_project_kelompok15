// Membatasi rute untuk role tertentu, contoh: authorize("admin"), authorize("kasir").
module.exports = (...roles) =>
  (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return next({ name: "Forbidden" });
    }
    next();
  };
