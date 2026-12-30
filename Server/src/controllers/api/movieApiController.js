const { success, fail } = require("../../utils/apiResponse");
const Movie = require("../../models/Movie");
const {
  asyncHandler,
  HttpError,
  requireEntity,
} = require("../../utils/controllerHelpers");
const {
  getMoviesWithActiveScreenings,
} = require("../../services/movieService");
const { MOVIE_STATUS } = require("../../config/constants");
const {
  getScreeningsWithFilters,
  getPriceByHallTypeWithConfig,
} = require("../../services/screeningService");
const { getOperationConfig } = require("../../services/operationsService");

const publicStatuses = [MOVIE_STATUS.NOW_SHOWING, MOVIE_STATUS.COMING_SOON];

async function requirePublicMovie(id) {
  const movie = await requireEntity(Movie, id, "Movie");
  if (!publicStatuses.includes(movie.status)) {
    throw new HttpError(404, "Movie not found");
  }
  return movie;
}

function buildPosterUrl(baseUrl, posterImage) {
  const value = String(posterImage || "").trim();
  if (!value) {
    return null;
  }

  if (value.startsWith("http://") || value.startsWith("https://")) {
    return value;
  }

  if (value.startsWith("/")) {
    return `${baseUrl}${value}`;
  }

  return `${baseUrl}/uploads/posters/${value}`;
}

// Normalizes a movie value to a plain object and returns a new API-friendly movie object
function toApiMovie(movie, baseUrl) {
  const normalizedMovie = movie && movie.toObject ? movie.toObject() : movie;
  return {
    ...normalizedMovie,
    posterUrl: buildPosterUrl(baseUrl, normalizedMovie.posterImage),
  };
}

function parseLimit(rawLimit, fallback = 50, min = 1, max = 200) {
  const parsed = Number(rawLimit ?? fallback);
  if (!Number.isFinite(parsed)) {
    return fallback;
  }

  return Math.max(min, Math.min(max, Math.floor(parsed)));
}

// Returns active movies with normalized poster URLs
exports.listMovies = asyncHandler(async (req, res) => {
  const baseUrl = `${req.protocol}://${req.get("host")}`;

  try {
    const movies = await getMoviesWithActiveScreenings({
      status: {
        $in: publicStatuses,
      },
    });
    const moviesWithPosterUrl = movies.map((movie) =>
      toApiMovie(movie, baseUrl),
    );

    return success(res, {
      message: "Movies fetched successfully",
      data: moviesWithPosterUrl,
    });
  } catch (err) {
    return fail(res, {
      status: 500,
      message: err.message || "Failed to fetch movies",
    });
  }
});

// Returns one movie by id with API-ready poster URL.
exports.getMovieById = asyncHandler(async (req, res) => {
  const baseUrl = `${req.protocol}://${req.get("host")}`;
  const movie = await requirePublicMovie(req.params.id);

  return success(res, {
    message: "Movie fetched successfully",
    data: toApiMovie(movie, baseUrl),
  });
});

// Returns upcoming screenings for a movie with computed ticket prices.
exports.getMovieScreenings = asyncHandler(async (req, res) => {
  const now = new Date();
  const safeLimit = parseLimit(req.query.limit);

  await requirePublicMovie(req.params.id);

  const { screenings } = await getScreeningsWithFilters({
    movieId: req.params.id,
    hallId: null,
    date: null,
    tab: "upcoming",
    searchTerm: "",
    now,
    includeCancelled: false,
  });
  const operationConfig = await getOperationConfig({ createIfMissing: false });

  const normalized = screenings
    .map((screening) => {
      return {
        id: String(screening._id),
        startAt: new Date(screening.startAt),
        endAt: new Date(screening.endAt),
        status: "upcoming",
        price: getPriceByHallTypeWithConfig(
          screening.hall?.hallType,
          operationConfig.ticketPricing,
        ),
        hall: screening.hall
          ? {
              id: String(screening.hall._id),
              name: screening.hall.name,
              hallType: screening.hall.hallType || "Standard",
              underMaintenance: Boolean(screening.hall.underMaintenance),
            }
          : null,
      };
    })
    .slice(0, safeLimit);

  return success(res, {
    message: "Movie screenings fetched successfully",
    data: normalized,
    meta: {
      movieId: req.params.id,
      status: "upcoming",
      limit: safeLimit,
      total: normalized.length,
    },
  });
});
