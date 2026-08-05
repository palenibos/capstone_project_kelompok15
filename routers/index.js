const express = require("express");
const router = express.Router();

const UserController = require("../controllers/UserController/UserController.js");

router.get("/", (req, res) => {
    res.send("Hello, World!");
});

router.post("/register", UserController.addUser);
router.post("/login", UserController.login);

module.exports = router;