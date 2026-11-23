require("dotenv").config({ quiet: true });

const express = require("express");
const cors = require("cors");
const app = express();
const port = process.env.PORT || 3000;
const router = require("./routers/index");

app.use(cors());
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use("/", router);

if (require.main === module) {
  app.listen(port, () => {
    console.log(`Server berjalan di port ${port}`);
  });
}

module.exports = app;
