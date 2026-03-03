const Movie = require("../models/Movie");
const Screening = require("../models/Screening");
const { validateMovieInput } = require("../utils/inputValidators");
const {
  isValidObjectId,
  renderForm,
  renderErrorPage,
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

exports.listMovies = async (req, res) => {
  try {
    const { tab, q } = req.query;
    const selectedTab = [
      "now-showing",
      "coming-soon",
      "archived",
      "all",
    ].includes(tab)
      ? tab
      : "now-showing";
    const searchTerm = typeof q === "string" ? q.trim() : "";

    const query = {};

    if (selectedTab === "now-showing") {
      query.status = "Now Showing";
    } else if (selectedTab === "coming-soon") {
      query.status = "Coming Soon";
    } else if (selectedTab === "archived") {
      query.status = "Archived";
    }

    if (searchTerm) {
      query.title = { $regex: escapeRegex(searchTerm), $options: "i" };
    }

    const movies = await Movie.find(query).sort({ updatedAt: -1 });

    const now = new Date();
    const movieIds = movies.map((movie) => movie._id);
    const activeScreeningsByMovieId = {};

    if (movieIds.length > 0) {
      const activeScreeningCounts = await Screening.aggregate([
        {
          $match: {
            movie: { $in: movieIds },
            endAt: { $gte: now },
          },
        },
        {
          $group: {
            _id: "$movie",
            count: { $sum: 1 },
          },
        },
      ]);

      activeScreeningCounts.forEach((entry) => {
        activeScreeningsByMovieId[String(entry._id)] = entry.count;
      });
    }

    const moviesWithMetadata = movies.map((movie) => ({
      ...(movie.toObject ? movie.toObject() : movie),
      activeScreeningsCount: activeScreeningsByMovieId[String(movie._id)] || 0,
    }));

    const [nowShowingCount, comingSoonCount, archivedCount] = await Promise.all(
      [
        Movie.countDocuments({ status: "Now Showing" }),
        Movie.countDocuments({ status: "Coming Soon" }),
        Movie.countDocuments({ status: "Archived" }),
      ],
    );

    res.render("movies/list", {
      movies: moviesWithMetadata,
      filters: {
        tab: selectedTab,
        q: searchTerm,
      },
      summary: {
        nowShowing: nowShowingCount,
        comingSoon: comingSoonCount,
        archived: archivedCount,
      },
      username: req.session.username,
    });
  } catch (error) {
    console.error("Error fetching movies:", error);
    return renderErrorPage(res, {
      statusCode: 500,
      title: "Error",
      message: "Failed to fetch movies",
    });
  }
};

exports.viewMovie = asyncHandler(async (req, res) => {
  const movie = await requireEntity(Movie, req.params.id, "Movie");

  return res.render("movies/view", {
    movie,
    username: req.session.username,
  });
});

exports.createForm = async (req, res) => {
  return renderForm(
    res,
    "movies/form",
    buildFormState({
      movie: null,
      req,
      formData: {},
    }),
  );
};

exports.createMovie = async (req, res) => {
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

  try {
    await Movie.create({
      title: data.title,
      durationMins: data.durationMins,
      genre: data.genre,
      description: data.description,
      posterImage: data.posterImage || undefined,
      status: data.status,
      rating: data.rating,
    });

    return res.redirect("/movies");
  } catch (error) {
    console.error("Error creating movie:", error);

    if (isDuplicateKeyError(error)) {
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

    return renderErrorPage(res, {
      statusCode: 500,
      title: "Error",
      message: "Failed to create movie",
    });
  }
};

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

exports.updateMovie = async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return renderErrorPage(res, {
      statusCode: 404,
      title: "Not Found",
      message: "Movie not found",
    });
  }

  const movie = await Movie.findById(req.params.id);

  if (!movie) {
    return renderErrorPage(res, {
      statusCode: 404,
      title: "Not Found",
      message: "Movie not found",
    });
  }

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

  // Check if archiving a movie with future screenings
  if (data.status === "Archived" && movie.status !== "Archived") {
    const futureScreening = await Screening.exists({
      movie: req.params.id,
      startAt: { $gte: new Date() },
    });

    if (futureScreening) {
      errors.push(
        "Cannot archive this movie. It has scheduled screenings in the future. Please remove all future screenings first.",
      );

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
  }

  try {
    await Movie.findByIdAndUpdate(req.params.id, {
      title: data.title,
      durationMins: data.durationMins,
      genre: data.genre,
      description: data.description,
      posterImage: data.posterImage || undefined,
      status: data.status,
      rating: data.rating,
    });

    return res.redirect("/movies");
  } catch (error) {
    console.error("Error updating movie:", error);

    if (isDuplicateKeyError(error)) {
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

    return renderErrorPage(res, {
      statusCode: 500,
      title: "Error",
      message: "Failed to update movie",
    });
  }
};

exports.deleteMovie = async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return renderErrorPage(res, {
      statusCode: 404,
      title: "Not Found",
      message: "Movie not found",
    });
  }

  try {
    const inUse = await Screening.exists({ movie: req.params.id });

    if (inUse) {
      return renderErrorPage(res, {
        statusCode: 400,
        title: "Movie In Use",
        message:
          "This movie has scheduled screenings and cannot be deleted. Please remove all screenings for this movie first.",
      });
    }

    const movie = await Movie.findByIdAndDelete(req.params.id);

    if (!movie) {
      return renderErrorPage(res, {
        statusCode: 404,
        title: "Not Found",
        message: "Movie not found",
      });
    }

    return res.redirect("/movies");
  } catch (error) {
    console.error("Error deleting movie:", error);
    return renderErrorPage(res, {
      statusCode: 500,
      title: "Error",
      message: "Failed to delete movie",
    });
  }
};
