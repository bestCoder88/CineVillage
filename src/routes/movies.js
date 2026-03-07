const express = require("express");
const movieController = require("../controllers/movieController");
const { uploadPoster } = require("../config/multer");

const router = express.Router();

// Multer error handler middleware
const handleUploadError = (err, req, res, next) => {
  if (err) {
    const formData = req.body || {};
    return res.status(400).render("movies/form", {
      movie: null,
      username: req.session.username,
      errors: [err.message || "File upload failed. Please try again."],
      formData,
    });
  }
  next();
};

// List all movies
router.get("/", movieController.listMovies);

// Show create form
router.get("/create", movieController.createForm);

// Show movie detail
router.get("/:id/view", movieController.viewMovie);

// Create new movie (with file upload support)
router.post(
  "/",
  uploadPoster.single("posterFile"),
  handleUploadError,
  movieController.createMovie,
);

// Show edit form
router.get("/:id/edit", movieController.editForm);

// Update movie (with file upload support)
router.post(
  "/:id",
  uploadPoster.single("posterFile"),
  handleUploadError,
  movieController.updateMovie,
);

// Delete movie
router.post("/:id/delete", movieController.deleteMovie);

module.exports = router;
