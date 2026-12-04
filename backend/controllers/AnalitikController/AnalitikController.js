const { jalankanAnalitik } = require("../../helpers/analitik");

class AnalitikController {
  // POST /analitik/perbarui: tombol "Perbarui" di dashboard. Melatih ulang model di service analitik
  // lalu hasil (prediksi menu, forecasting, kebutuhan bahan, evaluasi) tersimpan di database.
  static async perbarui(req, res, next) {
    try {
      const hasil = await jalankanAnalitik();
      res.status(200).json({ ...hasil, message: "Prediksi dan forecasting diperbarui" });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = AnalitikController;
