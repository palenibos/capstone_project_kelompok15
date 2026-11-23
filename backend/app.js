require("dotenv").config()

const express = require("express");
const cors = require("cors"); // 1. Tambahkan ini di atas
const app = express();
const port = process.env.PORT || 3000;
const router = require("./routers/index"); 

app.use(cors()); // 2. Tambahkan ini sebelum express.json() & router
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use("/", router);

app.listen(port, () => {
  console.log(`Example app listening on port ${port}`);
});