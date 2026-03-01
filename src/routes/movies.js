const express = require("express");
const movieController = require("../controllers/movieController");

const router = express.Router();

// List all movies
router.get("/", movieController.listMovies);

// Show create form
router.get("/create", movieController.createForm);

// Show movie detail
router.get("/:id/view", movieController.viewMovie);

// Create new movie
router.post("/", movieController.createMovie);

// Show edit form
router.get("/:id/edit", movieController.editForm);

// Update movie
router.post("/:id", movieController.updateMovie);

// Delete movie
router.post("/:id/delete", movieController.deleteMovie);

module.exports = router;
