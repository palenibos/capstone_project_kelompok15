const express = require("express");
const router = express.Router();

const UserController = require("../controllers/UserController/UserController.js");
const PenggunaController = require("../controllers/PenggunaController/PenggunaController.js");
const CategoryController = require("../controllers/CategoryController/CategoryController");
const CuisineController = require("../controllers/CuisineController/CuisineController");
const authentication = require("../middlewares/authentication.js");
const authorize = require("../middlewares/authorize");
const errorHandler = require("../middlewares/errorHandler");

router.get("/", (req, res) => {
  res.send("Hello, World!");
});

// --- PUBLIK ---
router.get("/Category", CategoryController.fetchAllCategory);
router.get("/menu", CuisineController.fetchAllCuisine);
router.get("/menu/:id", CuisineController.getCuisineById);
router.get("/category/:id", CategoryController.getCategoryById);

router.post("/login", UserController.login);
router.post("/register", UserController.register);

// --- PERLU LOGIN ---
router.use(authentication);

router.get("/me", UserController.me);

// Menu (admin)
router.post("/add-food", authorize("admin"), CuisineController.addNewCuisine);
router.put("/menu/:id", authorize("admin"), CuisineController.updateCuisineById);
router.delete("/menu/:id", authorize("admin"), CuisineController.deleteCuisineById);

// Kelola pengguna & hak akses (admin)
router.get("/users", authorize("admin"), PenggunaController.daftar);
router.post("/users", authorize("admin"), PenggunaController.tambah);
router.get("/users/:id", authorize("admin"), PenggunaController.detail);
router.put("/users/:id", authorize("admin"), PenggunaController.ubah);
router.patch("/users/:id/status", authorize("admin"), PenggunaController.ubahStatus);
router.patch("/users/:id/role", authorize("admin"), PenggunaController.ubahRole);
router.get("/riwayat-role", authorize("admin"), PenggunaController.riwayatRole);

router.use(errorHandler);

module.exports = router;
