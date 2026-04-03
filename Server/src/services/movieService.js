const Movie = require("../models/Movie");
const Screening = require("../models/Screening");
const { MOVIE_STATUS, SCREENING_STATUS } = require("../config/constants");

const ARCHIVE_BLOCKED_MESSAGE =
  "Cannot archive this movie. It has scheduled screenings in the future. Please remove all future screenings first.";

const DURATION_CHANGE_BLOCKED_MESSAGE =
  "Cannot change movie duration. This movie has ongoing or upcoming screenings. Please remove those screenings first.";

// Get movies with count of active screenings for listing page.
async function getMoviesWithActiveScreenings(query = {}) {
  const movies = await Movie.find(query).sort({ updatedAt: -1 });
  const now = new Date();
  const movieIds = movies.map((movie) => movie._id);
  const activeScreeningsByMovieId = {};

  // Avoid running aggregate if no movies found
  if (movieIds.length > 0) {
    const activeScreeningCounts = await Screening.aggregate([
      {
        $match: {
          movie: { $in: movieIds },
          endAt: { $gte: now },
          status: { $ne: SCREENING_STATUS.CANCELLED },
        },
      },
      { $group: { _id: "$movie", count: { $sum: 1 } } },
    ]);

    activeScreeningCounts.forEach((entry) => {
      activeScreeningsByMovieId[String(entry._id)] = entry.count;
    });
  }

  return movies.map((movie) => ({
    ...(movie.toObject ? movie.toObject() : movie),
    activeScreeningsCount: activeScreeningsByMovieId[String(movie._id)] || 0,
  }));
}

// Calculate summary counts
async function calculateMovieSummary() {
  const [nowShowingCount, comingSoonCount, archivedCount] = await Promise.all([
    Movie.countDocuments({ status: MOVIE_STATUS.NOW_SHOWING }),
    Movie.countDocuments({ status: MOVIE_STATUS.COMING_SOON }),
    Movie.countDocuments({ status: MOVIE_STATUS.ARCHIVED }),
  ]);

  return {
    nowShowing: nowShowingCount,
    comingSoon: comingSoonCount,
    archived: archivedCount,
  };
}

// Validate if movie can transition to archived status (no future screenings).
async function validateMovieLifecycleTransition({
  movieId,
  currentStatus,
  nextStatus,
}) {
  if (
    nextStatus !== MOVIE_STATUS.ARCHIVED ||
    currentStatus === MOVIE_STATUS.ARCHIVED
  ) {
    return [];
  }

  const futureScreening = await Screening.exists({
    movie: movieId,
    startAt: { $gte: new Date() },
    status: { $ne: SCREENING_STATUS.CANCELLED },
  });

  if (!futureScreening) {
    return [];
  }

  return [ARCHIVE_BLOCKED_MESSAGE];
}

// Validate if movie duration can be changed.
async function validateDurationChange({
  movieId,
  currentDuration,
  newDuration,
}) {
  // If duration hasn't changed, no validation needed
  if (currentDuration === newDuration) {
    return [];
  }

  // Check if there are any ongoing or upcoming screenings for this movie
  const activeOrUpcomingScreening = await Screening.exists({
    movie: movieId,
    endAt: { $gt: new Date() },
    status: { $ne: SCREENING_STATUS.CANCELLED },
  });

  if (!activeOrUpcomingScreening) {
    return [];
  }

  return [DURATION_CHANGE_BLOCKED_MESSAGE];
}

// delete movie only if it has no screenings
async function deleteMovieWithRules(movieId) {
  const inUse = await Screening.exists({ movie: movieId });
  if (inUse) {
    return { deleted: false, reason: "in-use", movie: null };
  }

  const movie = await Movie.findByIdAndDelete(movieId);
  return { deleted: Boolean(movie), reason: null, movie };
}

module.exports = {
  getMoviesWithActiveScreenings,
  calculateMovieSummary,
  validateMovieLifecycleTransition,
  validateDurationChange,
  deleteMovieWithRules,
  ARCHIVE_BLOCKED_MESSAGE,
  DURATION_CHANGE_BLOCKED_MESSAGE,
};
