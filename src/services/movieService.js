const Movie = require("../models/Movie");
const Screening = require("../models/Screening");
const { MOVIE_STATUS } = require("../config/constants");

const ARCHIVE_BLOCKED_MESSAGE =
  "Cannot archive this movie. It has scheduled screenings in the future. Please remove all future screenings first.";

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
  });

  if (!futureScreening) {
    return [];
  }

  return [ARCHIVE_BLOCKED_MESSAGE];
}

async function deleteMovieWithRules(movieId) {
  const inUse = await Screening.exists({ movie: movieId });
  if (inUse) {
    return { deleted: false, reason: "in-use", movie: null };
  }

  const movie = await Movie.findByIdAndDelete(movieId);
  return { deleted: Boolean(movie), reason: null, movie };
}

module.exports = {
  validateMovieLifecycleTransition,
  deleteMovieWithRules,
  ARCHIVE_BLOCKED_MESSAGE,
};
