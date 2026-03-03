function normalizeString(value) {
  return typeof value === "string" ? value.trim() : "";
}

function validateMovieInput(input = {}) {
  const title = normalizeString(input.title);
  const description = normalizeString(input.description);
  const posterImage = normalizeString(input.posterImage);
  const durationMinsRaw = input.durationMins;
  const genre = input.genre;
  const status = input.status;
  const rating = input.rating;

  const errors = [];

  if (!title) {
    errors.push("Movie title is required.");
  }

  if (
    !durationMinsRaw ||
    Number.isNaN(Number(durationMinsRaw)) ||
    Number(durationMinsRaw) < 1
  ) {
    errors.push("Valid duration in minutes is required.");
  }

  if (!genre) {
    errors.push("Genre is required.");
  }

  if (!description) {
    errors.push("Description is required.");
  }

  if (!status) {
    errors.push("Status is required.");
  }

  if (!rating) {
    errors.push("Rating is required.");
  }

  return {
    errors,
    data: {
      title,
      durationMins: Number(durationMinsRaw),
      genre,
      description,
      posterImage,
      status,
      rating,
    },
    formData: {
      title,
      durationMins: durationMinsRaw,
      genre,
      description,
      posterImage,
      status,
      rating,
    },
  };
}

function validateHallInput(input = {}, { isValidObjectId }) {
  const name = normalizeString(input.name);
  const seatPlanId = input.seatPlanId;
  const underMaintenance =
    input.underMaintenance === "true" || input.underMaintenance === true;

  const errors = [];

  if (!name) {
    errors.push("Hall name is required.");
  }

  if (!seatPlanId || !isValidObjectId(seatPlanId)) {
    errors.push("Seat plan is required.");
  }

  return {
    errors,
    data: {
      name,
      seatPlanId,
      underMaintenance,
    },
    formData: {
      hallName: name,
      selectedSeatPlanId: seatPlanId || "",
    },
  };
}

function validateScreeningInput(input = {}, { isValidObjectId }) {
  const movieId = input.movieId;
  const hallId = input.hallId;
  const startAt = input.startAt;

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

  return {
    errors,
    formData: {
      movieId,
      hallId,
      startAt,
    },
  };
}

module.exports = {
  validateMovieInput,
  validateHallInput,
  validateScreeningInput,
};
