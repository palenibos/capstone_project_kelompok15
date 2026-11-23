const { Category } = require("../../models");

class CategoryController {
  static async fetchAllCategory(req, res, next) {
    try {
      const categories = await Category.findAll();
      res.status(200).json(categories);
    } catch (error) {
      next(error);
    }
  }

  static async getCategoryById(req, res, next) {
    try {
      const { id } = req.params;
      const category = await Category.findByPk(id);
      if (!category) throw { name: "NotFound" };
      res.status(200).json(category);
    } catch (error) {
      next(error);
    }
  }
}

module.exports = CategoryController; // Pastikan baris ini ada!