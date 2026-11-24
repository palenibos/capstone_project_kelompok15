const { Op } = require("sequelize");
const { Cuisine, Category } = require("../../models");
const { sisaPorsiMenu } = require("../../helpers/stok");

class CuisineController {
  // Method untuk GET /menu
  static async fetchAllCuisine(req, res, next) {
    try {
      const { kategori, cari } = req.query;
      const where = {};
      if (cari) where.name = { [Op.iLike]: `%${cari}%` };
      const cuisines = await Cuisine.findAll({
        where,
        include: [{ model: Category, attributes: ["id", "name"], ...(kategori ? { where: { name: kategori } } : {}) }],
        order: [["id", "ASC"]],
      });
      const sisa = await sisaPorsiMenu();
      res.status(200).json(cuisines.map((c) => ({ ...c.toJSON(), sisa_porsi: sisa[c.id] ?? null })));
    } catch (error) {
      next(error);
    }
  }

  // Method untuk GET /menu/:id
  static async getCuisineById(req, res, next) {
    try {
      const { id } = req.params;
      if (!Number.isInteger(Number(id))) throw { name: "NotFound" };
      const cuisine = await Cuisine.findByPk(id, { include: [{ model: Category, attributes: ["id", "name"] }] });
      if (!cuisine) throw { name: "NotFound" };
      const sisa = await sisaPorsiMenu();
      res.status(200).json({ ...cuisine.toJSON(), sisa_porsi: sisa[cuisine.id] ?? null });
    } catch (error) {
      next(error);
    }
  }

  // Method untuk POST /add-food
  static async addNewCuisine(req, res, next) {
    try {
      const { name, description, price, imgUrl, categoryId } = req.body;
      const newCuisine = await Cuisine.create({
        name,
        description,
        price,
        imgUrl,
        categoryId,
        authorId: req.user.id
      });
      res.status(201).json(newCuisine);
    } catch (error) {
      next(error);
    }
  }

  // Method untuk PUT /menu/:id
  static async updateCuisineById(req, res, next) {
    try {
      const { id } = req.params;
      const { name, description, price, imgUrl, categoryId } = req.body;
      const cuisine = await Cuisine.findByPk(id);
      if (!cuisine) throw { name: "NotFound" };

      await cuisine.update({ name, description, price, imgUrl, categoryId });
      res.status(200).json({ message: "Cuisine updated successfully" });
    } catch (error) {
      next(error);
    }
  }

  // Method untuk DELETE /menu/:id
  static async deleteCuisineById(req, res, next) {
    try {
      const { id } = req.params;
      const cuisine = await Cuisine.findByPk(id);
      if (!cuisine) throw { name: "NotFound" };

      await cuisine.destroy();
      res.status(200).json({ message: "Cuisine deleted successfully" });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = CuisineController;