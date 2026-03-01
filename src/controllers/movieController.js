const Movie = require("../models/Movie");
const Screening = require("../models/Screening");
const {
  isValidObjectId,
  renderForm,
  renderErrorPage,
  isDuplicateKeyError,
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
    const movies = await Movie.find().sort({ createdAt: -1 });

    res.render("movies/list", { movies, username: req.session.username });
  } catch (error) {
    console.error("Error fetching movies:", error);
    return renderErrorPage(res, {
      statusCode: 500,
      title: "Error",
      message: "Failed to fetch movies",
    });
  }
};

exports.viewMovie = async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return renderErrorPage(res, {
      statusCode: 404,
      title: "Not Found",
      message: "Movie not found",
    });
  }

  try {
    const movie = await Movie.findById(req.params.id);

    if (!movie) {
      return renderErrorPage(res, {
        statusCode: 404,
        title: "Not Found",
        message: "Movie not found",
      });
    }

    return res.render("movies/view", {
      movie,
      username: req.session.username,
    });
  } catch (error) {
    console.error("Error fetching movie:", error);
    return renderErrorPage(res, {
      statusCode: 500,
      title: "Error",
      message: "Failed to fetch movie",
    });
  }
};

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
  const {
    title,
    durationMins,
    genre,
    description,
    posterImage,
    status,
    rating,
  } = req.body;
  const normalizedTitle = typeof title === "string" ? title.trim() : "";
  const normalizedDescription =
    typeof description === "string" ? description.trim() : "";
  const normalizedPosterImage =
    typeof posterImage === "string" ? posterImage.trim() : "";
  const errors = [];

  if (!normalizedTitle) {
    errors.push("Movie title is required.");
  }

  if (
    !durationMins ||
    isNaN(Number(durationMins)) ||
    Number(durationMins) < 1
  ) {
    errors.push("Valid duration in minutes is required.");
  }

  if (!genre) {
    errors.push("Genre is required.");
  }

  if (!normalizedDescription) {
    errors.push("Description is required.");
  }

  if (!status) {
    errors.push("Status is required.");
  }

  if (!rating) {
    errors.push("Rating is required.");
  }

  if (errors.length > 0) {
    return renderForm(
      res,
      "movies/form",
      buildFormState({
        movie: null,
        req,
        errors,
        formData: {
          title: normalizedTitle,
          durationMins,
          genre,
          description: normalizedDescription,
          posterImage: normalizedPosterImage,
          status,
          rating,
        },
      }),
      400,
    );
  }

  try {
    await Movie.create({
      title: normalizedTitle,
      durationMins: Number(durationMins),
      genre,
      description: normalizedDescription,
      posterImage: normalizedPosterImage || undefined,
      status,
      rating,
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
          formData: {
            title: normalizedTitle,
            durationMins,
            genre,
            description: normalizedDescription,
            posterImage: normalizedPosterImage,
            status,
            rating,
          },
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

exports.editForm = async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return renderErrorPage(res, {
      statusCode: 404,
      title: "Not Found",
      message: "Movie not found",
    });
  }

  try {
    const movie = await Movie.findById(req.params.id);

    if (!movie) {
      return renderErrorPage(res, {
        statusCode: 404,
        title: "Not Found",
        message: "Movie not found",
      });
    }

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
  } catch (error) {
    console.error("Error fetching movie:", error);
    return renderErrorPage(res, {
      statusCode: 500,
      title: "Error",
      message: "Failed to fetch movie",
    });
  }
};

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

  const {
    title,
    durationMins,
    genre,
    description,
    posterImage,
    status,
    rating,
  } = req.body;
  const normalizedTitle = typeof title === "string" ? title.trim() : "";
  const normalizedDescription =
    typeof description === "string" ? description.trim() : "";
  const normalizedPosterImage =
    typeof posterImage === "string" ? posterImage.trim() : "";
  const errors = [];

  if (!normalizedTitle) {
    errors.push("Movie title is required.");
  }

  if (
    !durationMins ||
    isNaN(Number(durationMins)) ||
    Number(durationMins) < 1
  ) {
    errors.push("Valid duration in minutes is required.");
  }

  if (!genre) {
    errors.push("Genre is required.");
  }

  if (!normalizedDescription) {
    errors.push("Description is required.");
  }

  if (!status) {
    errors.push("Status is required.");
  }

  if (!rating) {
    errors.push("Rating is required.");
  }

  const movieStub = { _id: req.params.id };

  if (errors.length > 0) {
    return renderForm(
      res,
      "movies/form",
      buildFormState({
        movie: movieStub,
        req,
        errors,
        formData: {
          title: normalizedTitle,
          durationMins,
          genre,
          description: normalizedDescription,
          posterImage: normalizedPosterImage,
          status,
          rating,
        },
      }),
      400,
    );
  }

  // Check if archiving a movie with future screenings
  if (status === "Archived" && movie.status !== "Archived") {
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
          formData: {
            title: normalizedTitle,
            durationMins,
            genre,
            description: normalizedDescription,
            posterImage: normalizedPosterImage,
            status,
            rating,
          },
        }),
        400,
      );
    }
  }

  try {
    await Movie.findByIdAndUpdate(req.params.id, {
      title: normalizedTitle,
      durationMins: Number(durationMins),
      genre,
      description: normalizedDescription,
      posterImage: normalizedPosterImage || undefined,
      status,
      rating,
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
          formData: {
            title: normalizedTitle,
            durationMins,
            genre,
            description: normalizedDescription,
            posterImage: normalizedPosterImage,
            status,
            rating,
          },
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
