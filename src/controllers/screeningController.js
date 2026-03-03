const Screening = require("../models/Screening");
const Movie = require("../models/Movie");
const Hall = require("../models/Hall");
const { validateScreeningInput } = require("../utils/inputValidators");
const {
  isValidObjectId,
  renderForm,
  renderErrorPage,
  asyncHandler,
  requireEntity,
} = require("../utils/controllerHelpers");
const {
  validateScreeningSchedule,
  loadMoviesAndHalls,
} = require("../services/screeningService");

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
      isSelectable: !h.underMaintenance || String(h._id) === selectedHallId,
    })),
  };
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

exports.listScreenings = async (req, res) => {
  try {
    const { hallId, date, tab, q } = req.query;
    const query = {};
    const now = new Date();
    const selectedTab = ["today", "upcoming", "past", "all"].includes(tab)
      ? tab
      : "today";
    const isDefaultTodayView = !tab;
    const normalizedQuery = typeof q === "string" ? q.trim() : "";

    const startOfToday = new Date(now);
    startOfToday.setHours(0, 0, 0, 0);
    const endOfToday = new Date(now);
    endOfToday.setHours(23, 59, 59, 999);

    if (hallId && isValidObjectId(hallId)) {
      query.hall = hallId;
    }

    const andConditions = [];

    if (selectedTab === "today") {
      andConditions.push({ startAt: { $lte: endOfToday } });
      andConditions.push({ endAt: { $gte: startOfToday } });

      if (isDefaultTodayView) {
        andConditions.push({ endAt: { $gte: now } });
      }
    } else if (selectedTab === "upcoming") {
      andConditions.push({ startAt: { $gt: now } });
    } else if (selectedTab === "past") {
      andConditions.push({ endAt: { $lt: now } });
    }

    if (date) {
      const startOfDay = new Date(date);
      startOfDay.setHours(0, 0, 0, 0);
      const endOfDay = new Date(date);
      endOfDay.setHours(23, 59, 59, 999);
      andConditions.push({ startAt: { $lte: endOfDay } });
      andConditions.push({ endAt: { $gte: startOfDay } });
    }

    if (andConditions.length > 0) {
      query.$and = andConditions;
    }

    if (normalizedQuery) {
      const searchPattern = new RegExp(
        normalizedQuery.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
        "i",
      );
      const [matchingMovies, matchingHalls] = await Promise.all([
        Movie.find({ title: searchPattern }).select("_id"),
        Hall.find({ name: searchPattern }).select("_id"),
      ]);

      const movieIds = matchingMovies.map((movie) => movie._id);
      const hallIds = matchingHalls.map((hall) => hall._id);

      query.$or = [{ movie: { $in: movieIds } }, { hall: { $in: hallIds } }];
    }

    let screenings = await Screening.find(query)
      .populate("movie", "title durationMins posterImage status")
      .populate("hall", "name underMaintenance")
      .sort({ startAt: 1 });

    if (selectedTab === "today") {
      const statusRank = (screening) => {
        const startAtDate = new Date(screening.startAt);
        const endAtDate = new Date(screening.endAt);
        if (endAtDate < now) return 2;
        if (startAtDate <= now && endAtDate >= now) return 0;
        return 1;
      };

      screenings = screenings.sort((left, right) => {
        const rankDiff = statusRank(left) - statusRank(right);
        if (rankDiff !== 0) return rankDiff;
        return new Date(left.startAt) - new Date(right.startAt);
      });
    }

    const halls = await Hall.find().sort({ name: 1 });

    // Fetch upcoming screenings in halls under maintenance
    const maintenanceHallIds = halls
      .filter((h) => h.underMaintenance)
      .map((h) => h._id);

    const maintenanceScreenings = await Screening.find({
      hall: { $in: maintenanceHallIds },
      endAt: { $gte: now },
    })
      .populate("movie", "title")
      .populate("hall", "name")
      .sort({ startAt: 1 })
      .lean();

    const todayOverviewQuery = {
      $and: [
        { startAt: { $lte: endOfToday } },
        { endAt: { $gte: startOfToday } },
      ],
    };

    if (hallId && isValidObjectId(hallId)) {
      todayOverviewQuery.hall = hallId;
    }

    const todayOverviewScreenings =
      await Screening.find(todayOverviewQuery).select("startAt endAt");
    const oneHourFromNow = new Date(now.getTime() + 60 * 60 * 1000);

    const todayOverview = {
      total: todayOverviewScreenings.length,
      ongoing: todayOverviewScreenings.filter(
        (screening) =>
          new Date(screening.startAt) <= now &&
          new Date(screening.endAt) >= now,
      ).length,
      startingSoon: todayOverviewScreenings.filter((screening) => {
        const startAtDate = new Date(screening.startAt);
        return startAtDate > now && startAtDate <= oneHourFromNow;
      }).length,
    };

    const displayDate = date ? new Date(date) : now;
    const displayDateLabel = displayDate.toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });

    const showingLabelMap = {
      today: `Today (${displayDateLabel})`,
      upcoming: "Upcoming",
      past: "Past",
      all: "All Screenings",
    };

    res.render("screenings/list", {
      screenings,
      halls,
      maintenanceScreenings,
      filters: {
        hallId: hallId || "",
        date: date || "",
        tab: selectedTab,
        q: normalizedQuery,
      },
      showingLabel: showingLabelMap[selectedTab],
      todayOverview,
      now,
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

exports.viewScreening = asyncHandler(async (req, res) => {
  const screening = await requireEntity(Screening, req.params.id, "Screening", {
    populate: ["movie", "hall"],
  });

  return res.render("screenings/view", {
    screening,
    username: req.session.username,
  });
});

exports.createForm = async (req, res) => {
  const { movies, halls } = await loadMoviesAndHalls();
  const { hallId } = req.query;

  return renderForm(
    res,
    "screenings/form",
    buildFormState({
      screening: null,
      req,
      formData: { hallId: hallId || "" },
      movies,
      halls,
    }),
  );
};

exports.createScreening = async (req, res) => {
  const { errors, formData } = validateScreeningInput(req.body, {
    isValidObjectId,
  });
  const { movieId, hallId, startAt } = formData;

  const { movies, halls } = await loadMoviesAndHalls();

  if (errors.length > 0) {
    return renderForm(
      res,
      "screenings/form",
      buildFormState({
        screening: null,
        req,
        errors,
        formData,
        movies,
        halls,
      }),
      400,
    );
  }

  try {
    const {
      errors: scheduleErrors,
      startDate,
      endDate,
    } = await validateScreeningSchedule({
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
          formData,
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

exports.editForm = asyncHandler(async (req, res) => {
  const screening = await requireEntity(Screening, req.params.id, "Screening");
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
});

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

  const { errors, formData } = validateScreeningInput(req.body, {
    isValidObjectId,
  });
  const { movieId, hallId, startAt } = formData;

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
        formData,
        movies,
        halls,
      }),
      400,
    );
  }

  try {
    const {
      errors: scheduleErrors,
      startDate,
      endDate,
    } = await validateScreeningSchedule({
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
          formData,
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

exports.deleteScreening = asyncHandler(async (req, res) => {
  const screening = await requireEntity(Screening, req.params.id, "Screening");
  await Screening.findByIdAndDelete(screening._id);
  return res.redirect("/screenings");
});
