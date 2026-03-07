const Movie = require("../models/Movie");
const Screening = require("../models/Screening");
const {
  MOVIE_STATUS,
  AUDIT_ACTIONS,
  ENTITY_TYPES,
} = require("../config/constants");
const { appendAuditLog } = require("../services/auditLogService");
const {
  validateMovieLifecycleTransition,
  deleteMovieWithRules,
} = require("../services/movieService");
const { validateMovieInput } = require("../utils/inputValidators");
const {
  renderForm,
  isDuplicateKeyError,
  escapeRegex,
  asyncHandler,
  requireEntity,
} = require("../utils/controllerHelpers");

function buildFormState({ movie = null, req, errors = [], formData = {} }) {
  return {
    movie,
    username: req.session.username,
    errors,
    formData,
  };
}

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

  const query = {};
  if (selectedTab === "now-showing") query.status = "Now Showing";
  if (selectedTab === "coming-soon") query.status = "Coming Soon";
  if (selectedTab === "archived") query.status = "Archived";
  if (searchTerm) {
    query.title = { $regex: escapeRegex(searchTerm), $options: "i" };
  }

  const movies = await Movie.find(query).sort({ updatedAt: -1 });
  const now = new Date();
  const movieIds = movies.map((movie) => movie._id);
  const activeScreeningsByMovieId = {};

  if (movieIds.length > 0) {
    const activeScreeningCounts = await Screening.aggregate([
      { $match: { movie: { $in: movieIds }, endAt: { $gte: now } } },
      { $group: { _id: "$movie", count: { $sum: 1 } } },
    ]);

    activeScreeningCounts.forEach((entry) => {
      activeScreeningsByMovieId[String(entry._id)] = entry.count;
    });
  }

  const moviesWithMetadata = movies.map((movie) => ({
    ...(movie.toObject ? movie.toObject() : movie),
    activeScreeningsCount: activeScreeningsByMovieId[String(movie._id)] || 0,
  }));

  const [nowShowingCount, comingSoonCount, archivedCount] = await Promise.all([
    Movie.countDocuments({ status: MOVIE_STATUS.NOW_SHOWING }),
    Movie.countDocuments({ status: MOVIE_STATUS.COMING_SOON }),
    Movie.countDocuments({ status: MOVIE_STATUS.ARCHIVED }),
  ]);

  return res.render("movies/list", {
    movies: moviesWithMetadata,
    deleteMessage,
    filters: { tab: selectedTab, q: searchTerm },
    summary: {
      nowShowing: nowShowingCount,
      comingSoon: comingSoonCount,
      archived: archivedCount,
    },
    username: req.session.username,
  });
});

exports.viewMovie = asyncHandler(async (req, res) => {
  const movie = await requireEntity(Movie, req.params.id, "Movie");

  return res.render("movies/view", {
    movie,
    username: req.session.username,
  });
});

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

  // Handle poster image: prioritize uploaded file over URL
  let posterImage = data.posterImage || undefined;
  if (req.file) {
    // Store relative path from public directory
    posterImage = `/uploads/posters/${req.file.filename}`;
  }

  let createdMovie;
  try {
    createdMovie = await Movie.create({
      title: data.title,
      durationMins: data.durationMins,
      genre: data.genre,
      description: data.description,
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

  // Handle poster image: prioritize uploaded file over URL
  let posterImage = data.posterImage || undefined;
  if (req.file) {
    // Store relative path from public directory
    posterImage = `/uploads/posters/${req.file.filename}`;
  } else if (!data.posterImage && movie.posterImage) {
    // Keep existing poster if no new file or URL provided
    posterImage = movie.posterImage;
  }

  try {
    await Movie.findByIdAndUpdate(req.params.id, {
      title: data.title,
      durationMins: data.durationMins,
      genre: data.genre,
      description: data.description,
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
