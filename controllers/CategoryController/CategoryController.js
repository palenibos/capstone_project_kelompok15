const { Category } = require("../../models");

class CategoryController {
  static async fetchAllCategory(req, res, next) {
    try {
      const categoryinfo = await Category.findAll();

      res.status(200).json({
        categoryinfo,
      });
    } catch (error) {
      next(error);
    }
  }

  static async getCategoryById(req, res, next) {
    try {
      const { id } = req.params;

      const category = await Category.findByPk(id);

      if (!category) {
        throw { name: "Not Found Category" };
      }

      res.status(200).json(category);
    } catch (error) {
      console.log(error);
      next(error);
    }
  }

  
}

module.exports = CategoryController;