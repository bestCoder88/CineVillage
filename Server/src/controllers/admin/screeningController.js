const Screening = require("../../models/Screening");
const { BookingSeat } = require("../../models/BookingSeat");
const {
  MOVIE_STATUS,
  AUDIT_ACTIONS,
  ENTITY_TYPES,
} = require("../../config/constants");
const { appendAuditLog } = require("../../services/auditLogService");
const { validateScreeningInput } = require("../../utils/inputValidators");
const {
  isValidObjectId,
  renderForm,
  asyncHandler,
  requireEntity,
} = require("../../utils/controllerHelpers");
const {
  validateScreeningSchedule,
  loadMoviesAndHalls,
  getTodayOverview,
  getMaintenanceScreenings,
  getScreeningsWithFilters,
  enrichScreeningsForDisplay,
  buildSeatLayoutSnapshot,
  buildSeatStatuses,
  hasSoldSeatsForScreening,
  countSoldSeatsForScreening,
  appendSoldSeatCounts,
  cancelScreeningWithReason,
  SCREENING_STATUS,
} = require("../../services/screeningService");
const {
  getActivePendingSeatNumbers,
} = require("../../services/seatReservationService");

async function buildScreeningSeatState(screeningId) {
  const screening = await requireEntity(Screening, screeningId, "Screening", {
    populate: [
      {
        path: "movie",
        select: "title genre rating durationMins posterImage description",
      },
      {
        path: "hall",
        select: "name hallType seatPlan",
        populate: { path: "seatPlan", select: "seatRows" },
      },
    ],
  });

  const seatRows = screening.hall?.seatPlan?.seatRows || [];
  const soldSeatNumbers = await BookingSeat.findSoldSeatNumbersByScreening(
    screening._id,
  );
  const pendingSeatNumbers = getActivePendingSeatNumbers(screening);
  const unavailableSeatNumbers = [
    ...new Set([...soldSeatNumbers, ...pendingSeatNumbers]),
  ];
  const seatLayout = buildSeatLayoutSnapshot(seatRows);
  const seats = buildSeatStatuses(seatRows, unavailableSeatNumbers);

  return {
    screening,
    seatLayout,
    seats,
    soldCount: seats.filter((seat) => seat.status === "sold").length,
    availableCount: seats.filter((seat) => seat.status === "available").length,
  };
}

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
        m.status !== MOVIE_STATUS.ARCHIVED || String(m._id) === selectedMovieId,
    })),
    halls: halls.map((h) => ({
      ...(h.toObject ? h.toObject() : h),
      isCurrent: String(h._id) === selectedHallId,
      isSelectable: !h.underMaintenance || String(h._id) === selectedHallId,
    })),
  };
}

// Format date to "YYYY-MM-DDTHH:mm" for datetime-local input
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

// To find the display name of a movie or hall based on ID
function findOptionName(options, id, fallback = "Unknown") {
  const found = (options || []).find(
    (option) => String(option._id) === String(id),
  );
  return found ? found.name || found.title || fallback : fallback;
}

async function renderScreeningsListPage(
  req,
  res,
  { errors = [], status = 200 } = {},
) {
  const { hallId, date, tab, q } = req.query;
  const now = new Date();
  const normalizedQuery = typeof q === "string" ? q.trim() : "";
  const validHallId = hallId && isValidObjectId(hallId) ? hallId : null;

  const { screenings, selectedTab } = await getScreeningsWithFilters({
    hallId: validHallId,
    date,
    tab,
    searchTerm: normalizedQuery,
    now,
  });

  const screeningsWithSoldCounts = await appendSoldSeatCounts(screenings);
  const enrichedScreenings = enrichScreeningsForDisplay(
    screeningsWithSoldCounts,
    now,
  );
  const todayOverview = await getTodayOverview(validHallId, now);
  const { maintenanceScreenings, halls } = await getMaintenanceScreenings(now);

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

  return res.status(status).render("screenings/list", {
    screenings: enrichedScreenings,
    halls,
    maintenanceScreenings,
    errors,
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
}

// List screenings with filtering, search, and "today" tab special handling
exports.listScreenings = asyncHandler(async (req, res) => {
  return renderScreeningsListPage(req, res);
});

// Show screening detail page
exports.viewScreening = asyncHandler(async (req, res) => {
  const seatState = await buildScreeningSeatState(req.params.id);

  return res.render("screenings/view", {
    screening: seatState.screening,
    seatLayout: seatState.seatLayout,
    seats: seatState.seats,
    soldCount: seatState.soldCount,
    availableCount: seatState.availableCount,
    username: req.session.username,
  });
});

exports.getScreeningSeatStatuses = asyncHandler(async (req, res) => {
  const seatState = await buildScreeningSeatState(req.params.id);

  return res.json({
    message: "Seat statuses fetched successfully.",
    data: {
      screeningId: String(seatState.screening._id),
      seatLayout: seatState.seatLayout,
      seats: seatState.seats,
      soldCount: seatState.soldCount,
      availableCount: seatState.availableCount,
      refreshedAt: new Date().toISOString(),
    },
  });
});

// Show create form
exports.createForm = asyncHandler(async (req, res) => {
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
});

// Handle create screening form submission
exports.createScreening = asyncHandler(async (req, res) => {
  const { errors, formData } = validateScreeningInput(req.body, {
    isValidObjectId,
  });
  const { movieId, hallId, startAt } = formData;

  const { movies, halls } = await loadMoviesAndHalls();
  const movieTitle = findOptionName(movies, movieId, movieId);
  const hallName = findOptionName(halls, hallId, hallId);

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

  const {
    errors: scheduleErrors,
    startDate,
    endDate,
  } = await validateScreeningSchedule({
    movieId,
    hallId,
    startAt,
  });

  // If schedule validation fails, re-render form with errors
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

  // Create the screening
  const createdScreening = await Screening.create({
    movie: movieId,
    hall: hallId,
    startAt: startDate,
    endAt: endDate,
  });
  await appendAuditLog({
    req,
    entityType: ENTITY_TYPES.SCREENING,
    action: AUDIT_ACTIONS.CREATE,
    entityId: createdScreening._id,
    summary: `Created screening for "${movieTitle}" in "${hallName}"`,
  });

  return res.redirect("/screenings");
});

// Show edit form for a screening
exports.editForm = asyncHandler(async (req, res) => {
  const screening = await requireEntity(Screening, req.params.id, "Screening");
  if (screening.status === SCREENING_STATUS.CANCELLED) {
    return renderScreeningsListPage(req, res, {
      errors: ["Cancelled screenings cannot be edited."],
      status: 400,
    });
  }
  const hasSoldSeats = await hasSoldSeatsForScreening(screening._id);
  if (hasSoldSeats) {
    return renderScreeningsListPage(req, res, {
      errors: [
        "This screening cannot be edited because one or more seats are already booked.",
      ],
      status: 400,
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
});

// Handle edit screening form submission
exports.updateScreening = asyncHandler(async (req, res) => {
  const screening = await requireEntity(Screening, req.params.id, "Screening");
  if (screening.status === SCREENING_STATUS.CANCELLED) {
    return renderScreeningsListPage(req, res, {
      errors: ["Cancelled screenings cannot be edited."],
      status: 400,
    });
  }
  const hasSoldSeats = await hasSoldSeatsForScreening(screening._id);
  if (hasSoldSeats) {
    return renderScreeningsListPage(req, res, {
      errors: [
        "This screening cannot be edited because one or more seats are already booked.",
      ],
      status: 400,
    });
  }

  const { errors, formData } = validateScreeningInput(req.body, {
    isValidObjectId,
  });
  const { movieId, hallId, startAt } = formData;

  const { movies, halls } = await loadMoviesAndHalls();
  const movieTitle = findOptionName(movies, movieId, movieId);
  const hallName = findOptionName(halls, hallId, hallId);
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
  await appendAuditLog({
    req,
    entityType: ENTITY_TYPES.SCREENING,
    action: AUDIT_ACTIONS.UPDATE,
    entityId: req.params.id,
    summary: `Updated screening for "${movieTitle}" in "${hallName}"`,
  });

  return res.redirect("/screenings");
});

// Handle screening deletion
exports.deleteScreening = asyncHandler(async (req, res) => {
  const screening = await requireEntity(Screening, req.params.id, "Screening", {
    populate: ["movie", "hall"],
  });
  const movieTitle = screening.movie?.title || "Unknown Movie";
  const hallName = screening.hall?.name || "Unknown Hall";
  const soldSeatsCount = await countSoldSeatsForScreening(screening._id);

  if (soldSeatsCount > 0) {
    const cancellationReason = String(req.body?.cancellationReason || "").trim();
    const action = String(req.body?.action || "").trim();

    if (action !== "cancel-screening" || cancellationReason.length === 0) {
      return renderScreeningsListPage(req, res, {
        errors: [
          `${soldSeatsCount} seats have already been sold for this screening. Please provide a cancellation reason.`,
        ],
        status: 400,
      });
    }

    if (cancellationReason.length > 300) {
      return renderScreeningsListPage(req, res, {
        errors: ["Cancellation reason must be 300 characters or fewer."],
        status: 400,
      });
    }

    const cancelled = await cancelScreeningWithReason(
      screening._id,
      cancellationReason,
    );

    await appendAuditLog({
      req,
      entityType: ENTITY_TYPES.SCREENING,
      action: AUDIT_ACTIONS.CANCEL,
      entityId: screening._id,
      summary: `Cancelled screening for "${movieTitle}" in "${hallName}". Reason: ${cancellationReason.slice(0, 160)}`,
    });

    if (!cancelled) {
      await requireEntity(Screening, req.params.id, "Screening");
    }

    return res.redirect("/screenings");
  }

  // Only allow hard-delete when no sold seats.
  // Keep previous ongoing-protection for hard deletes.
  const now = new Date();
  const isOngoing = screening.startAt <= now && screening.endAt > now;
  if (isOngoing) {
    return renderScreeningsListPage(req, res, {
      errors: ["Ongoing screenings cannot be deleted."],
      status: 400,
    });
  }

  if (screening.status === SCREENING_STATUS.CANCELLED) {
    return renderScreeningsListPage(req, res, {
      errors: ["Cancelled screenings cannot be hard-deleted."],
      status: 400,
    });
  }

  await Screening.findByIdAndDelete(screening._id);
  await appendAuditLog({
    req,
    entityType: ENTITY_TYPES.SCREENING,
    action: AUDIT_ACTIONS.DELETE,
    entityId: screening._id,
    summary: `Deleted screening for "${movieTitle}" in "${hallName}"`,
  });
  return res.redirect("/screenings");
});
