const express = require("express");
const cuisineRouter = require("./routers/cuisineRouter");

const app = express();
const port = process.env.PORT || 3000;
const router = express.Router();

app.use(express.urlencoded({ extended: true }));
app.use(express.json());

app.use("/", router);

app.listen(port, () => {
  console.log(`Example app listening on port ${port}`);
});