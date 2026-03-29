const Movie = require("../../models/Movie");
const {
  MOVIE_STATUS,
  AUDIT_ACTIONS,
  ENTITY_TYPES,
} = require("../../config/constants");
const { appendAuditLog } = require("../../services/auditLogService");
const {
  getMoviesWithActiveScreenings,
  calculateMovieSummary,
  validateMovieLifecycleTransition,
  validateDurationChange,
  deleteMovieWithRules,
} = require("../../services/movieService");
const { validateMovieInput } = require("../../utils/inputValidators");
const {
  renderForm,
  isDuplicateKeyError,
  escapeRegex,
  asyncHandler,
  requireEntity,
} = require("../../utils/controllerHelpers");

function buildFormState({ movie = null, req, errors = [], formData = {} }) {
  return {
    movie,
    username: req.session.username,
    errors,
    formData,
  };
}

// List movies with filtering and search
exports.listMovies = asyncHandler(async (req, res) => {
  const { tab, q, deleteError } = req.query;
  const selectedTab = [
    "now-showing",
    "coming-soon",
    "archived",
    "all",
  ].includes(tab)
    ? tab
    : "now-showing";
  const searchTerm = typeof q === "string" ? q.trim() : "";
  const deleteMessage =
    deleteError === "in-use"
      ? "This movie has scheduled screenings and cannot be deleted."
      : "";

  // Build query based on filters
  const query = {};
  if (selectedTab === "now-showing") query.status = "Now Showing";
  if (selectedTab === "coming-soon") query.status = "Coming Soon";
  if (selectedTab === "archived") query.status = "Archived";
  if (searchTerm) {
    query.title = { $regex: escapeRegex(searchTerm), $options: "i" };
  }

  const moviesWithMetadata = await getMoviesWithActiveScreenings(query); // Get movies with active screenings count for listing page.
  const summary = await calculateMovieSummary(); // Calculate summary counts for dashboard display.

  return res.render("movies/list", {
    movies: moviesWithMetadata,
    deleteMessage,
    filters: { tab: selectedTab, q: searchTerm },
    summary,
    username: req.session.username,
  });
});

// Show movie detail page
exports.viewMovie = asyncHandler(async (req, res) => {
  const movie = await requireEntity(Movie, req.params.id, "Movie");

  return res.render("movies/view", {
    movie,
    username: req.session.username,
  });
});

// Show create form
exports.createForm = asyncHandler(async (req, res) => {
  return renderForm(
    res,
    "movies/form",
    buildFormState({
      movie: null,
      req,
      formData: {},
    }),
  );
});

// Handle create movie form submission
exports.createMovie = asyncHandler(async (req, res) => {
  const { errors, data, formData } = validateMovieInput(req.body);

  if (errors.length > 0) {
    return renderForm(
      res,
      "movies/form",
      buildFormState({
        movie: null,
        req,
        errors,
        formData,
      }),
      400,
    );
  }

  let posterImage = data.posterImage || undefined;
  if (req.file) {
    posterImage = `/uploads/posters/${req.file.filename}`;
  }

  let createdMovie;
  try {
    createdMovie = await Movie.create({
      title: data.title,
      durationMins: data.durationMins,
      genre: data.genre,
      description: data.description,
      director: data.director,
      cast: data.cast,
      posterImage: posterImage,
      status: data.status,
      rating: data.rating,
    });
  } catch (error) {
    if (!isDuplicateKeyError(error)) {
      throw error;
    }

    return renderForm(
      res,
      "movies/form",
      buildFormState({
        movie: null,
        req,
        errors: ["A movie with this title already exists."],
        formData,
      }),
      400,
    );
  }

  await appendAuditLog({
    req,
    entityType: ENTITY_TYPES.MOVIE,
    action: AUDIT_ACTIONS.CREATE,
    entityId: createdMovie._id,
    summary: `Created movie "${createdMovie.title}"`,
  });

  return res.redirect("/movies");
});

// Show edit form for a movie
exports.editForm = asyncHandler(async (req, res) => {
  const movie = await requireEntity(Movie, req.params.id, "Movie");

  return renderForm(
    res,
    "movies/form",
    buildFormState({
      movie,
      req,
      formData: {
        title: movie.title,
        durationMins: movie.durationMins,
        genre: movie.genre,
        description: movie.description,
        director: movie.director,
        cast: movie.cast,
        posterImage: movie.posterImage || "",
        status: movie.status,
        rating: movie.rating,
      },
    }),
  );
});

exports.updateMovie = asyncHandler(async (req, res) => {
  const movie = await requireEntity(Movie, req.params.id, "Movie");

  const { errors, data, formData } = validateMovieInput(req.body);

  const movieStub = { _id: req.params.id };

  if (errors.length > 0) {
    return renderForm(
      res,
      "movies/form",
      buildFormState({
        movie: movieStub,
        req,
        errors,
        formData,
      }),
      400,
    );
  }

  // Validate if movie can transition to archived status (no future screenings).
  const lifecycleErrors = await validateMovieLifecycleTransition({
    movieId: req.params.id,
    currentStatus: movie.status,
    nextStatus: data.status,
  });
  if (lifecycleErrors.length > 0) {
    return renderForm(
      res,
      "movies/form",
      buildFormState({
        movie: movieStub,
        req,
        errors: [...errors, ...lifecycleErrors],
        formData,
      }),
      400,
    );
  }

  // Block changes if there are ongoing or upcoming screenings
  const durationErrors = await validateDurationChange({
    movieId: req.params.id,
    currentDuration: movie.durationMins,
    newDuration: data.durationMins,
  });
  if (durationErrors.length > 0) {
    return renderForm(
      res,
      "movies/form",
      buildFormState({
        movie: movieStub,
        req,
        errors: [...errors, ...durationErrors],
        formData,
      }),
      400,
    );
  }

  let posterImage = data.posterImage || undefined;
  if (req.file) {
    posterImage = `/uploads/posters/${req.file.filename}`;
  } else if (!data.posterImage && movie.posterImage) {
    posterImage = movie.posterImage;
  }

  try {
    await Movie.findByIdAndUpdate(req.params.id, {
      title: data.title,
      durationMins: data.durationMins,
      genre: data.genre,
      description: data.description,
      director: data.director,
      cast: data.cast,
      posterImage: posterImage,
      status: data.status,
      rating: data.rating,
    });
  } catch (error) {
    if (!isDuplicateKeyError(error)) {
      throw error;
    }

    return renderForm(
      res,
      "movies/form",
      buildFormState({
        movie: movieStub,
        req,
        errors: ["A movie with this title already exists."],
        formData,
      }),
      400,
    );
  }

  const action =
    data.status === MOVIE_STATUS.ARCHIVED &&
    movie.status !== MOVIE_STATUS.ARCHIVED
      ? AUDIT_ACTIONS.ARCHIVE
      : AUDIT_ACTIONS.UPDATE;
  await appendAuditLog({
    req,
    entityType: ENTITY_TYPES.MOVIE,
    action,
    entityId: req.params.id,
    summary:
      action === AUDIT_ACTIONS.ARCHIVE
        ? `Archived movie "${data.title}"`
        : `Updated movie "${data.title}"`,
  });

  return res.redirect("/movies");
});

exports.deleteMovie = asyncHandler(async (req, res) => {
  const movie = await requireEntity(Movie, req.params.id, "Movie");
  const deletionResult = await deleteMovieWithRules(movie._id);

  // If movie is in use, redirect back with error message
  if (!deletionResult.deleted && deletionResult.reason === "in-use") {
    return res.redirect("/movies?deleteError=in-use");
  }
  if (!deletionResult.deleted) {
    await requireEntity(Movie, req.params.id, "Movie");
  }

  await appendAuditLog({
    req,
    entityType: ENTITY_TYPES.MOVIE,
    action: AUDIT_ACTIONS.DELETE,
    entityId: movie._id,
    summary: `Deleted movie "${movie.title}"`,
  });

  return res.redirect("/movies");
});
