const { getPasswordValidationErrors } = require("./passwordPolicy");

function normalizeString(value) {
  return typeof value === "string" ? value.trim() : "";
}

const HALL_TYPES = ["Standard", "IMAX", "Premium"];

function validateMovieInput(input = {}) {
  const title = normalizeString(input.title);
  const description = normalizeString(input.description);
  const director = normalizeString(input.director);
  const cast = normalizeString(input.cast);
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

  if (!director) {
    errors.push("Director is required.");
  }

  if (!cast) {
    errors.push("Cast is required.");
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
      director,
      cast,
      posterImage,
      status,
      rating,
    },
    formData: {
      title,
      durationMins: durationMinsRaw,
      genre,
      description,
      director,
      cast,
      posterImage,
      status,
      rating,
    },
  };
}

function validateHallInput(input = {}, { isValidObjectId }) {
  const name = normalizeString(input.name);
  const hallType = normalizeString(input.hallType);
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

  if (!hallType) {
    errors.push("Hall type is required.");
  } else if (!HALL_TYPES.includes(hallType)) {
    errors.push("Hall type must be Standard, IMAX, or Premium.");
  }

  return {
    errors,
    data: {
      name,
      hallType: hallType || "Standard",
      seatPlanId,
      underMaintenance,
    },
    formData: {
      hallName: name,
      selectedHallType: hallType || "Standard",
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

function validateCustomerRegisterInput(input = {}) {
  const username = normalizeString(input.username);
  const email = normalizeString(input.email).toLowerCase();
  const password = typeof input.password === "string" ? input.password : "";
  const phoneNumber = normalizeString(input.phoneNumber);

  const errors = [];

  if (!username) {
    errors.push("Username is required.");
  } else if (username.length < 3) {
    errors.push("Username must be at least 3 characters.");
  }

  if (!email) {
    errors.push("Email is required.");
  } else if (!email.includes("@")) {
    errors.push("Email format is invalid.");
  }

  if (!password) {
    errors.push("Password is required.");
  } else {
    errors.push(...getPasswordValidationErrors(password));
  }

  return {
    errors,
    data: {
      username,
      email,
      password,
      phoneNumber,
    },
  };
}

function validateCustomerLoginInput(input = {}) {
  const login = normalizeString(input.login || input.username || input.email);
  const password = typeof input.password === "string" ? input.password : "";

  const errors = [];
  if (!login) {
    errors.push("Username or email is required.");
  }

  if (!password) {
    errors.push("Password is required.");
  }

  return {
    errors,
    data: {
      login,
      password,
    },
  };
}

module.exports = {
  validateMovieInput,
  validateHallInput,
  validateScreeningInput,
  validateCustomerRegisterInput,
  validateCustomerLoginInput,
};
