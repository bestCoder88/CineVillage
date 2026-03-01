const Screening = require("../models/Screening");
const Movie = require("../models/Movie");
const Hall = require("../models/Hall");
const {
  isValidObjectId,
  renderForm,
  renderErrorPage,
} = require("../utils/controllerHelpers");

function buildFormState({
  screening = null,
  req,
  errors = [],
  formData = {},
  movies = [],
  halls = [],
}) {
  const selectedMovieId = String(formData.movieId || "");
  const selectedHallId = String(formData.hallId || "");

  return {
    screening,
    username: req.session.username,
    errors,
    formData,
    movies: movies.map((m) => ({
      ...(m.toObject ? m.toObject() : m),
      isCurrent: String(m._id) === selectedMovieId,
      isSelectable:
        m.status !== "Archived" || String(m._id) === selectedMovieId,
    })),
    halls: halls.map((h) => ({
      ...(h.toObject ? h.toObject() : h),
      isCurrent: String(h._id) === selectedHallId,
      isSelectable:
        !h.underMaintenance || String(h._id) === selectedHallId,
    })),
  };
}

async function loadMoviesAndHalls() {
  const movies = await Movie.find().sort({ title: 1 });
  const halls = await Hall.find().sort({ name: 1 });
  return { movies, halls };
}

function formatDateForInput(date) {
  if (!date) return "";
  const d = new Date(date);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  const hours = String(d.getHours()).padStart(2, "0");
  const minutes = String(d.getMinutes()).padStart(2, "0");
  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

async function validateScreeningSchedule({
  movieId,
  hallId,
  startAt,
  excludeScreeningId = null,
  currentMovieId = null,
  currentHallId = null,
}) {
  const startDate = new Date(startAt);

  if (isNaN(startDate.getTime())) {
    return {
      errors: ["Invalid start time format."],
    };
  }

  const now = new Date();
  if (startDate < now) {
    return {
      errors: [
        "Cannot schedule screenings in the past. Please select a future date and time.",
      ],
    };
  }

  const movie = await Movie.findById(movieId);
  if (!movie) {
    return {
      errors: ["Selected movie not found."],
    };
  }

  if (movie.status === "Archived" && String(movie._id) !== String(currentMovieId || "")) {
    return {
      errors: ["Cannot schedule archived movies. Please select an active movie."],
    };
  }

  const endDate = new Date(startDate.getTime() + movie.durationMins * 60000);

  const hall = await Hall.findById(hallId);
  if (!hall) {
    return {
      errors: ["Selected hall not found."],
    };
  }

  if (hall.underMaintenance && String(hall._id) !== String(currentHallId || "")) {
    return {
      errors: [
        "Cannot schedule in halls under maintenance. Please select an available hall.",
      ],
    };
  }

  const overlap = await Screening.hasOverlap(
    hallId,
    startDate,
    endDate,
    excludeScreeningId,
  );

  if (overlap) {
    await overlap.populate("movie", "title");
    await overlap.populate("hall", "name");

    return {
      errors: [
        `Time slot conflicts with existing screening: "${overlap.movie.title}" in ${overlap.hall.name} from ${overlap.startAt.toLocaleString()} to ${overlap.endAt.toLocaleString()}`,
      ],
    };
  }

  return {
    errors: [],
    movie,
    hall,
    startDate,
    endDate,
  };
}

exports.listScreenings = async (req, res) => {
  try {
    const { hallId, date } = req.query;
    const query = {};

    if (hallId && isValidObjectId(hallId)) {
      query.hall = hallId;
    }

    if (date) {
      const startOfDay = new Date(date);
      startOfDay.setHours(0, 0, 0, 0);
      const endOfDay = new Date(date);
      endOfDay.setHours(23, 59, 59, 999);
      query.startAt = { $gte: startOfDay, $lte: endOfDay };
    }

    const screenings = await Screening.find(query)
      .populate("movie", "title durationMins posterImage status")
      .populate("hall", "name underMaintenance")
      .sort({ startAt: 1 });

    const halls = await Hall.find().sort({ name: 1 });

    res.render("screenings/list", {
      screenings,
      halls,
      filters: { hallId: hallId || "", date: date || "" },
      username: req.session.username,
    });
  } catch (error) {
    console.error("Error fetching screenings:", error);
    return renderErrorPage(res, {
      statusCode: 500,
      title: "Error",
      message: "Failed to fetch screenings",
    });
  }
};

exports.viewScreening = async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return renderErrorPage(res, {
      statusCode: 404,
      title: "Not Found",
      message: "Screening not found",
    });
  }

  try {
    const screening = await Screening.findById(req.params.id)
      .populate("movie")
      .populate("hall");

    if (!screening) {
      return renderErrorPage(res, {
        statusCode: 404,
        title: "Not Found",
        message: "Screening not found",
      });
    }

    return res.render("screenings/view", {
      screening,
      username: req.session.username,
    });
  } catch (error) {
    console.error("Error fetching screening:", error);
    return renderErrorPage(res, {
      statusCode: 500,
      title: "Error",
      message: "Failed to fetch screening",
    });
  }
};

exports.createForm = async (req, res) => {
  const { movies, halls } = await loadMoviesAndHalls();

  return renderForm(
    res,
    "screenings/form",
    buildFormState({
      screening: null,
      req,
      formData: {},
      movies,
      halls,
    }),
  );
};

exports.createScreening = async (req, res) => {
  const { movieId, hallId, startAt } = req.body;
  const errors = [];

  if (!movieId || !isValidObjectId(movieId)) {
    errors.push("Movie is required.");
  }

  if (!hallId || !isValidObjectId(hallId)) {
    errors.push("Hall is required.");
  }

  if (!startAt) {
    errors.push("Start time is required.");
  }

  const { movies, halls } = await loadMoviesAndHalls();

  if (errors.length > 0) {
    return renderForm(
      res,
      "screenings/form",
      buildFormState({
        screening: null,
        req,
        errors,
        formData: { movieId, hallId, startAt },
        movies,
        halls,
      }),
      400,
    );
  }

  try {
    const { errors: scheduleErrors, startDate, endDate } =
      await validateScreeningSchedule({
        movieId,
        hallId,
        startAt,
      });

    if (scheduleErrors.length > 0) {
      return renderForm(
        res,
        "screenings/form",
        buildFormState({
          screening: null,
          req,
          errors: scheduleErrors,
          formData: { movieId, hallId, startAt },
          movies,
          halls,
        }),
        400,
      );
    }

    await Screening.create({
      movie: movieId,
      hall: hallId,
      startAt: startDate,
      endAt: endDate,
    });

    return res.redirect("/screenings");
  } catch (error) {
    console.error("Error creating screening:", error);
    return renderErrorPage(res, {
      statusCode: 500,
      title: "Error",
      message: "Failed to create screening",
    });
  }
};

exports.editForm = async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return renderErrorPage(res, {
      statusCode: 404,
      title: "Not Found",
      message: "Screening not found",
    });
  }

  try {
    const screening = await Screening.findById(req.params.id);

    if (!screening) {
      return renderErrorPage(res, {
        statusCode: 404,
        title: "Not Found",
        message: "Screening not found",
      });
    }

    const { movies, halls } = await loadMoviesAndHalls();

    return renderForm(
      res,
      "screenings/form",
      buildFormState({
        screening,
        req,
        formData: {
          movieId: String(screening.movie),
          hallId: String(screening.hall),
          startAt: formatDateForInput(screening.startAt),
        },
        movies,
        halls,
      }),
    );
  } catch (error) {
    console.error("Error fetching screening:", error);
    return renderErrorPage(res, {
      statusCode: 500,
      title: "Error",
      message: "Failed to fetch screening",
    });
  }
};

exports.updateScreening = async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return renderErrorPage(res, {
      statusCode: 404,
      title: "Not Found",
      message: "Screening not found",
    });
  }

  const screening = await Screening.findById(req.params.id);

  if (!screening) {
    return renderErrorPage(res, {
      statusCode: 404,
      title: "Not Found",
      message: "Screening not found",
    });
  }

  const { movieId, hallId, startAt } = req.body;
  const errors = [];

  if (!movieId || !isValidObjectId(movieId)) {
    errors.push("Movie is required.");
  }

  if (!hallId || !isValidObjectId(hallId)) {
    errors.push("Hall is required.");
  }

  if (!startAt) {
    errors.push("Start time is required.");
  }

  const { movies, halls } = await loadMoviesAndHalls();
  const screeningStub = { _id: req.params.id };

  if (errors.length > 0) {
    return renderForm(
      res,
      "screenings/form",
      buildFormState({
        screening: screeningStub,
        req,
        errors,
        formData: { movieId, hallId, startAt },
        movies,
        halls,
      }),
      400,
    );
  }

  try {
    const { errors: scheduleErrors, startDate, endDate } =
      await validateScreeningSchedule({
        movieId,
        hallId,
        startAt,
        excludeScreeningId: req.params.id,
        currentMovieId: screening.movie,
        currentHallId: screening.hall,
      });

    if (scheduleErrors.length > 0) {
      return renderForm(
        res,
        "screenings/form",
        buildFormState({
          screening: screeningStub,
          req,
          errors: scheduleErrors,
          formData: { movieId, hallId, startAt },
          movies,
          halls,
        }),
        400,
      );
    }

    await Screening.findByIdAndUpdate(req.params.id, {
      movie: movieId,
      hall: hallId,
      startAt: startDate,
      endAt: endDate,
    });

    return res.redirect("/screenings");
  } catch (error) {
    console.error("Error updating screening:", error);
    return renderErrorPage(res, {
      statusCode: 500,
      title: "Error",
      message: "Failed to update screening",
    });
  }
};

exports.deleteScreening = async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return renderErrorPage(res, {
      statusCode: 404,
      title: "Not Found",
      message: "Screening not found",
    });
  }

  try {
    const screening = await Screening.findByIdAndDelete(req.params.id);

    if (!screening) {
      return renderErrorPage(res, {
        statusCode: 404,
        title: "Not Found",
        message: "Screening not found",
      });
    }

    return res.redirect("/screenings");
  } catch (error) {
    console.error("Error deleting screening:", error);
    return renderErrorPage(res, {
      statusCode: 500,
      title: "Error",
      message: "Failed to delete screening",
    });
  }
};
