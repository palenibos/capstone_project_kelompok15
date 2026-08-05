const express = require("express");
const router = express.Router();

const UserController = require("../controllers/UserController/UserController.js");
const authentication = require("../middlewares/authentication.js")
const addUserAuthorization= require("../middlewares/authorization")
const errorHandler = require("../middlewares/errorHandler")


router.get("/", (req, res) => {
    res.send("Hello, World!");
});
router.post("/login", UserController.login);
router.use(authentication)
router.post("/add-user", addUserAuthorization, UserController.addUser);
router.use(errorHandler);

module.exports = router;