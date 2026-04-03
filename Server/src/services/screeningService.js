const Screening = require("../models/Screening");
const Movie = require("../models/Movie");
const Hall = require("../models/Hall");
const { BookingSeat, BOOKING_SEAT_STATUS } = require("../models/BookingSeat");
const { MOVIE_STATUS, SCREENING_STATUS } = require("../config/constants");
const {
  getOperationConfig,
  getTicketPriceByHallType,
  validateScreeningWithinOperatingHours,
} = require("./operationsService");

// Calculate the end time for a screening based on movie duration.
function calculateEndTime(startDate, durationMins) {
  return new Date(startDate.getTime() + durationMins * 60000);
}

// Validate screening schedule for creating/updating a screening.
async function validateScreeningSchedule({
  movieId,
  hallId,
  startAt,
  excludeScreeningId = null,
  currentMovieId = null,
  currentHallId = null,
}) {
  const startDate = new Date(startAt);

  // Check for invalid date format
  if (isNaN(startDate.getTime())) {
    return {
      errors: ["Invalid start time format."],
    };
  }

  // Prevent scheduling screenings in the past
  const now = new Date();
  if (startDate < now) {
    return {
      errors: [
        "Cannot schedule screenings in the past. Please select a future date and time.",
      ],
    };
  }

  // Validate movie existence and status
  const movie = await Movie.findById(movieId);
  if (!movie) {
    return {
      errors: ["Selected movie not found."],
    };
  }

  // Prevent scheduling archived movies
  if (
    movie.status === MOVIE_STATUS.ARCHIVED &&
    String(movie._id) !== String(currentMovieId || "")
  ) {
    return {
      errors: [
        "Cannot schedule archived movies. Please select an active movie.",
      ],
    };
  }

  const endDate = calculateEndTime(startDate, movie.durationMins);

  // Validate screening falls within cinema operating hours
  const operationConfig = await getOperationConfig();
  const operatingHoursValidation = validateScreeningWithinOperatingHours({
    startDate,
    endDate,
    weeklyHours: operationConfig.weeklyHours,
  });

  if (!operatingHoursValidation.isValid) {
    return {
      errors: [operatingHoursValidation.message],
    };
  }

  // Validate hall existence
  const hall = await Hall.findById(hallId);
  if (!hall) {
    return {
      errors: ["Selected hall not found."],
    };
  }

  if (
    hall.underMaintenance &&
    String(hall._id) !== String(currentHallId || "")
  ) {
    return {
      errors: [
        "Cannot schedule in halls under maintenance. Please select an available hall.",
      ],
    };
  }

  // Check for overlapping screenings in the same hall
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

// Used for screening form dropdowns
async function loadMoviesAndHalls() {
  const movies = await Movie.find().sort({ title: 1 });
  const halls = await Hall.find().sort({ name: 1 });
  return { movies, halls };
}

// Build MongoDB query for screening list based on filters
function buildScreeningQuery({ hallId, date, tab, now }) {
  const query = {};
  const selectedTab = ["today", "upcoming", "past", "all"].includes(tab)
    ? tab
    : "today";

  // Calculate start and end of today for "today" tab filtering
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);
  const endOfToday = new Date(now);
  endOfToday.setHours(23, 59, 59, 999);

  if (hallId) {
    query.hall = hallId;
  }

  const andConditions = [];

  if (selectedTab === "today") {
    andConditions.push({ startAt: { $lte: endOfToday } });
    andConditions.push({ endAt: { $gte: startOfToday } });

    // For default today view (no explicit tab), only show screenings that haven't ended yet
    if (!tab) {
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

  return { query, selectedTab };
}

// Add search conditions to query based on search term
async function addSearchConditions(query, searchTerm) {
  if (!searchTerm) return query;

  const normalizedQuery = searchTerm.trim();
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

  return query;
}

// Sort screenings by status for "today" tab (ongoing > upcoming > past)
function sortScreeningsByStatus(screenings, now) {
  const statusRank = (screening) => {
    const startAtDate = new Date(screening.startAt);
    const endAtDate = new Date(screening.endAt);
    if (endAtDate < now) return 2; // Past
    if (startAtDate <= now && endAtDate >= now) return 0; // Ongoing
    return 1; // Upcoming
  };

  return screenings.sort((left, right) => {
    const rankDiff = statusRank(left) - statusRank(right);
    if (rankDiff !== 0) return rankDiff;
    return new Date(left.startAt) - new Date(right.startAt);
  });
}

// Get today's overview statistics
async function getTodayOverview(hallId, now) {
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);
  const endOfToday = new Date(now);
  endOfToday.setHours(23, 59, 59, 999);

  const todayOverviewQuery = {
    status: { $ne: SCREENING_STATUS.CANCELLED },
    $and: [
      { startAt: { $lte: endOfToday } },
      { endAt: { $gte: startOfToday } },
    ],
  };

  if (hallId) {
    todayOverviewQuery.hall = hallId;
  }

  const todayOverviewScreenings =
    await Screening.find(todayOverviewQuery).select("startAt endAt");
  const oneHourFromNow = new Date(now.getTime() + 60 * 60 * 1000);

  return {
    total: todayOverviewScreenings.length,
    ongoing: todayOverviewScreenings.filter(
      (screening) =>
        new Date(screening.startAt) <= now && new Date(screening.endAt) >= now,
    ).length,
    startingSoon: todayOverviewScreenings.filter((screening) => {
      const startAtDate = new Date(screening.startAt);
      return startAtDate > now && startAtDate <= oneHourFromNow;
    }).length,
  };
}

// Get upcoming screenings in halls under maintenance
async function getMaintenanceScreenings(now) {
  const halls = await Hall.find().sort({ name: 1 });
  const maintenanceHallIds = halls
    .filter((h) => h.underMaintenance)
    .map((h) => h._id);

  const maintenanceScreenings = await Screening.find({
    hall: { $in: maintenanceHallIds },
    status: { $ne: SCREENING_STATUS.CANCELLED },
    endAt: { $gte: now },
  })
    .populate("movie", "title")
    .populate("hall", "name")
    .sort({ startAt: 1 })
    .lean();

  return { maintenanceScreenings, halls };
}

// Get screenings with filters and search
async function getScreeningsWithFilters({
  movieId = null,
  hallId,
  date,
  tab,
  searchTerm,
  now,
  includeCancelled = true,
}) {
  const { query, selectedTab } = buildScreeningQuery({
    hallId,
    date,
    tab,
    now,
  });

  if (movieId) {
    query.movie = movieId;
  }

  if (!includeCancelled) {
    query.status = { $ne: SCREENING_STATUS.CANCELLED };
  }

  await addSearchConditions(query, searchTerm);

  let screenings = await Screening.find(query)
    .populate("movie", "title durationMins posterImage status")
    .populate("hall", "name underMaintenance hallType")
    .sort({ startAt: 1 });

  if (selectedTab === "today") {
    screenings = sortScreeningsByStatus(screenings, now);
  }

  return { screenings, selectedTab };
}

// Enrich screenings with computed display fields for the view
function getScreeningDisplayStatus(screening, now = new Date()) {
  if (screening?.status === SCREENING_STATUS.CANCELLED) {
    return "Cancelled";
  }

  const startAtDate = new Date(screening?.startAt);
  const endAtDate = new Date(screening?.endAt);
  const nowDate = new Date(now);

  if (!Number.isFinite(startAtDate.getTime()) || !Number.isFinite(endAtDate.getTime())) {
    return "Upcoming";
  }

  if (endAtDate < nowDate) {
    return "Completed";
  }

  if (startAtDate <= nowDate && endAtDate >= nowDate) {
    return "Ongoing";
  }

  return "Upcoming";
}

function getScreeningStartTimeBucket(screening, now = new Date()) {
  const startAtDate = new Date(screening?.startAt);
  const nowDate = new Date(now);

  if (!Number.isFinite(startAtDate.getTime())) {
    return "completed";
  }

  return startAtDate > nowDate ? "upcoming" : "completed";
}

function enrichScreeningsForDisplay(screenings, now) {
  return screenings.map((screening) => {
    const startAtDate = new Date(screening.startAt);
    const endAtDate = new Date(screening.endAt);
    const status = getScreeningDisplayStatus(screening, now);

    const isCompleted = status === "Completed";
    const isCancelled = status === "Cancelled";
    const movieArchived = screening.movie?.status === "Archived";
    const hallMaintenance = screening.hall?.underMaintenance;
    const scheduledDurationMins = Math.round((endAtDate - startAtDate) / 60000);

    // Build remark
    let remark = "-";
    if (isCancelled && screening.cancellationReason) {
      remark = `Cancelled: ${screening.cancellationReason}`;
    } else if (isCancelled) {
      remark = "Cancelled";
    } else if (movieArchived && hallMaintenance) {
      remark = "Action needed: Movie archived; Hall under maintenance";
    } else if (movieArchived) {
      remark = "Action needed: Movie archived";
    } else if (hallMaintenance) {
      remark = "Action needed: Hall under maintenance";
    }

    const hasOperationalIssue = movieArchived || hallMaintenance || isCancelled;

    // Determine row CSS class
    const rowClass = isCancelled
      ? "screening-row-completed"
      : isCompleted
      ? "screening-row-completed"
      : hasOperationalIssue
        ? "screening-row-issue"
        : "screening-row-normal";

    return {
      ...(screening.toObject ? screening.toObject() : screening),
      displayStatus: status,
      isCompleted,
      isCancelled,
      scheduledDurationMins,
      remark,
      hasOperationalIssue,
      rowClass,
    };
  });
}

async function countSoldSeatsForScreening(screeningId) {
  return BookingSeat.countDocuments({
    screening: screeningId,
    status: BOOKING_SEAT_STATUS.SOLD,
  });
}

async function appendSoldSeatCounts(screenings = []) {
  const normalized = Array.isArray(screenings) ? screenings : [];
  const screeningIds = normalized.map((item) => item._id).filter(Boolean);

  if (screeningIds.length === 0) {
    return normalized;
  }

  const grouped = await BookingSeat.aggregate([
    {
      $match: {
        screening: { $in: screeningIds },
        status: BOOKING_SEAT_STATUS.SOLD,
      },
    },
    {
      $group: {
        _id: "$screening",
        soldSeatsCount: { $sum: 1 },
      },
    },
  ]);

  const soldCountByScreeningId = new Map(
    grouped.map((entry) => [String(entry._id), Number(entry.soldSeatsCount || 0)]),
  );

  return normalized.map((screening) => ({
    ...(screening.toObject ? screening.toObject() : screening),
    soldSeatsCount: soldCountByScreeningId.get(String(screening._id)) || 0,
  }));
}

async function cancelScreeningWithReason(screeningId, reason) {
  const trimmedReason = String(reason || "").trim();
  return Screening.findByIdAndUpdate(
    screeningId,
    {
      status: SCREENING_STATUS.CANCELLED,
      cancellationReason: trimmedReason,
      cancelledAt: new Date(),
    },
    { new: true, runValidators: true },
  );
}

// Check if a screening is currently ongoing.
function isScreeningOngoing(screening, now = new Date()) {
  const startAtDate = new Date(screening.startAt);
  const endAtDate = new Date(screening.endAt);
  return startAtDate <= now && endAtDate > now;
}

async function getPriceByHallType(hallType) {
  const operationConfig = await getOperationConfig();
  return getTicketPriceByHallType(operationConfig.ticketPricing, hallType);
}

function getPriceByHallTypeWithConfig(hallType, ticketPricing) {
  return getTicketPriceByHallType(ticketPricing, hallType);
}

function buildSeatLayoutSnapshot(seatRows = []) {
  const normalizedRows = Array.isArray(seatRows) ? seatRows : [];
  const rows = normalizedRows.map((row) => row.row);
  const seatsPerRow = normalizedRows.reduce(
    (max, row) =>
      Math.max(max, Array.isArray(row.seats) ? row.seats.length : 0),
    0,
  );

  return {
    rows,
    seatsPerRow,
  };
}

function buildSeatStatuses(seatRows = [], soldSeatNumbers = []) {
  const soldSet = new Set((soldSeatNumbers || []).map((seat) => String(seat)));
  const normalizedRows = Array.isArray(seatRows) ? seatRows : [];

  return normalizedRows.flatMap((row) => {
    const rowLabel = row?.row || "";
    const seats = Array.isArray(row?.seats) ? row.seats : [];

    return seats.map((seat) => {
      const seatNumber = `${rowLabel}${seat.number}`;
      return {
        seatNumber,
        seatType: seat.type || "standard",
        status: soldSet.has(seatNumber) ? "sold" : "available",
      };
    });
  });
}

async function hasSoldSeatsForScreening(screeningId) {
  const soldCount = await BookingSeat.countDocuments({
    screening: screeningId,
    status: BOOKING_SEAT_STATUS.SOLD,
  });

  return soldCount > 0;
}

module.exports = {
  validateScreeningSchedule,
  loadMoviesAndHalls,
  calculateEndTime,
  buildScreeningQuery,
  addSearchConditions,
  sortScreeningsByStatus,
  getTodayOverview,
  getMaintenanceScreenings,
  getScreeningsWithFilters,
  enrichScreeningsForDisplay,
  getScreeningDisplayStatus,
  getScreeningStartTimeBucket,
  isScreeningOngoing,
  getPriceByHallType,
  getPriceByHallTypeWithConfig,
  buildSeatLayoutSnapshot,
  buildSeatStatuses,
  hasSoldSeatsForScreening,
  countSoldSeatsForScreening,
  appendSoldSeatCounts,
  cancelScreeningWithReason,
  SCREENING_STATUS,
};
