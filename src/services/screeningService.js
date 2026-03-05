const Screening = require("../models/Screening");
const Movie = require("../models/Movie");
const Hall = require("../models/Hall");
const { MOVIE_STATUS } = require("../config/constants");
const {
  getOperationConfig,
  validateScreeningWithinOperatingHours,
} = require("./operationsService");

/**
 * Calculate the end time for a screening based on movie duration.
 * @param {Date} startDate - The screening start time
 * @param {number} durationMins - Movie duration in minutes
 * @returns {Date} The calculated end time
 */
function calculateEndTime(startDate, durationMins) {
  return new Date(startDate.getTime() + durationMins * 60000);
}

/**
 * Validate a screening schedule against business rules:
 * - Start time must be valid and in the future
 * - Movie must exist and not be archived (unless it's currently selected)
 * - Hall must exist and not be under maintenance (unless it's currently selected)
 * - No overlap with existing screenings in the same hall
 *
 * @param {Object} params
 * @param {string} params.movieId - The movie ObjectId
 * @param {string} params.hallId - The hall ObjectId
 * @param {string} params.startAt - The start time (ISO string or Date)
 * @param {string|null} params.excludeScreeningId - Screening ID to exclude from overlap check (for updates)
 * @param {string|null} params.currentMovieId - Currently selected movie ID (allows archived movies during edit)
 * @param {string|null} params.currentHallId - Currently selected hall ID (allows maintenance halls during edit)
 * @returns {Promise<{errors: string[], movie?: Object, hall?: Object, startDate?: Date, endDate?: Date}>}
 */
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

/**
 * Load all movies and halls for form dropdowns.
 * @returns {Promise<{movies: Array, halls: Array}>}
 */
async function loadMoviesAndHalls() {
  const movies = await Movie.find().sort({ title: 1 });
  const halls = await Hall.find().sort({ name: 1 });
  return { movies, halls };
}

module.exports = {
  validateScreeningSchedule,
  loadMoviesAndHalls,
  calculateEndTime,
};
