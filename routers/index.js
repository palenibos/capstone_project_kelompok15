const express = require("express");
const router = express.Router();

const UserController = require("../controllers/UserController/UserController.js");
const CategoryController = require("../controllers/CategoryController/CategoryController");
const CuisineController = require("../controllers/CuisineController/CuisineController");
const authentication = require("../middlewares/authentication.js");
const { authorization } = require("../middlewares/authorization");
const errorHandler = require("../middlewares/errorHandler");

router.get("/", (req, res) => {
  res.send("Hello, World!");
});

// --- PUBLIC ROUTES ---
router.get("/Category", CategoryController.fetchAllCategory);

// UBAH Controller METODE MENJADI CuisineController KARENA VARIABEL DI ATAS BERNAMA CuisineController
router.get("/menu", CuisineController.fetchAllCuisine); 

router.get("/menu/:id", CuisineController.getCuisineById);
router.get("/category/:id", CategoryController.getCategoryById);
router.get("/user/:id", UserController.getUserById);

router.post("/login", UserController.login);

// --- PROTECTED ROUTES ---
router.use(authentication);

router.get("/u/:id", UserController.getUserById);
router.post("/add-user", authorization, UserController.addUser);
router.post("/add-food", CuisineController.addNewCuisine);
router.put("/menu/:id", authorization, CuisineController.updateCuisineById);
router.delete("/menu/:id", authorization, CuisineController.deleteCuisineById);

router.use(errorHandler);

module.exports = router;