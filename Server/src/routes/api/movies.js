const express = require("express");
const movieApiController = require("../../controllers/api/movieApiController");

const router = express.Router();

router.get("/", movieApiController.listMovies);
router.get("/:id", movieApiController.getMovieById);
router.get("/:id/screenings", movieApiController.getMovieScreenings);

module.exports = router;
