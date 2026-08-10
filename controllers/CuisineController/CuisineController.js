const { Cuisine } = require("../../models");

class CuisineController {

  static async getCuisineById(req, res, next) {
    try {
      const { id } = req.params;

      let cuisine = await Cuisine.findByPk(id);

      if (!cuisine) {
        throw { name: "Not Found Cuisine" };
      }

      res.status(200).json(cuisine);

    } catch (error) {
      console.log(error);
      next(error);
    }
  }

  static async addNewCuisine(req, res, next) {
    try {
      const newFood = await Cuisine.create({
        ...req.body,
        authorId: req.user.id
      });

      res.status(201).json({
        message: `${req.body.name} added to the Cuisine Database!`,
        newFood
      });

    } catch (error) {
      console.log("ERROR ADD FOOD >>>", error);
      next(error);
    }
  }

  static async updateCuisineById(req, res, next) {
    try {
      const { id } = req.params;

      const {
        name,
        description,
        price,
        imgUrl,
        categoryId
      } = req.body;

      let cuisine = await Cuisine.findByPk(id);

      if (!cuisine) {
        throw { name: "Not Found Cuisine" };
      }

      let updatedCuisine = await Cuisine.update(
        {
          name,
          description,
          price,
          imgUrl,
          categoryId
        },
        {
          where: {
            id
          },
          returning: true
        }
      );

      res.status(200).json({
        message: `${name} updated successfully`,
        updatedCuisine: updatedCuisine[1][0]
      });

    } catch (error) {
      console.log("ERROR UPDATE FOOD >>>", error);
      next(error);
    }
  }

  static async deleteCuisineById(req, res, next) {
  try {
    const { id } = req.params;

    let cuisine = await Cuisine.findByPk(id);

    if (!cuisine) {
      throw { name: "Not Found Cuisine" };
    }

    let deletedCuisine = await Cuisine.destroy({
      where: {
        id
      }
    });

    res.status(200).json({
      message: `${cuisine.name} deleted successfully`,
      deletedCuisine
    });

  } catch (error) {
    console.log("ERROR DELETE FOOD >>>", error);
    next(error);
  }
}
}

module.exports = CuisineController;