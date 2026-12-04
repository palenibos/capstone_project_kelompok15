require("dotenv").config({ quiet: true });

const express = require("express");
const cors = require("cors");
const app = express();
const port = process.env.PORT || 3000;
const router = require("./routers/index");
const errorHandler = require("./middlewares/errorHandler");

// Bila backend di belakang reverse proxy (mis. hosting), isi TRUST_PROXY (biasanya 1) agar IP asli
// perangkat karyawan terbaca untuk aturan absen dari WiFi kafe. Kosongkan bila backend diakses langsung.
const trustProxy = process.env.TRUST_PROXY;
if (trustProxy) app.set("trust proxy", /^\d+$/.test(trustProxy) ? Number(trustProxy) : trustProxy === "true" ? true : trustProxy);

app.use(cors());
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use("/", router);
app.use((req, res) => res.status(404).json({ message: "Alamat tidak ditemukan" }));
// Dipasang di app (bukan hanya router) agar galat sebelum router, mis. body JSON rusak, juga dibalas JSON.
app.use(errorHandler);

if (require.main === module) {
  app.listen(port, () => {
    console.log(`Server berjalan di port ${port}`);
  });
  require("./jobs/analitikMalam").jadwalkanAnalitik();
}

module.exports = app;
