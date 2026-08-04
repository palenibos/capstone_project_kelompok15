const express = require("express");
const router = express.Router();

const UserController = require("../controllers/UserController/UserController.js");

router.get("/", (req, res) => {
    res.send("Hello, World!");
});

// router.get("/login", (req, res) => {
//     res.send("Anda Akan segera login");
// });

router.post("/register", UserController.addUser);
module.exports = router;