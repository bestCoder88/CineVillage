const jwt = require("jsonwebtoken");
const Customer = require("../models/Customer");
const { BookingSeat, BOOKING_SEAT_STATUS } = require("../models/BookingSeat");
const { TIME, SCREENING_STATUS } = require("../config/constants");
const { env } = require("../config/env");
const { getPasswordValidationErrors } = require("../utils/passwordPolicy");

const ACCESS_TOKEN_TTL_MS = 7 * TIME.ONE_DAY_MS;
const ACCESS_TOKEN_TTL_SECONDS = Math.floor(ACCESS_TOKEN_TTL_MS / 1000);

function createAuthError({ status, code, message, details = null }) {
  const error = new Error(message);
  error.status = status;
  error.code = code;
  error.details = details;
  return error;
}

function mapDuplicateCustomerCreateError(error, {
  fallbackMessage = "Customer already exists.",
} = {}) {
  if (!error || error.code !== 11000) {
    return null;
  }

  const duplicateField = error?.keyPattern?.username
    ? "username"
    : error?.keyPattern?.email
      ? "email"
      : null;

  return createAuthError({
    status: 409,
    code: "CONFLICT",
    message: duplicateField
      ? `Customer ${duplicateField} already exists.`
      : fallbackMessage,
    details: duplicateField ? { field: duplicateField } : null,
  });
}

function normalizeLogin(value) {
  return String(value || "").trim();
}

function normalizeEmail(value) {
  return normalizeLogin(value).toLowerCase();
}

function buildCustomerPayload(customer) {
  return {
    id: String(customer._id),
    username: customer.username,
    email: customer.email,
    phoneNumber: customer.phoneNumber || "",
    isActive: Boolean(customer.isActive),
  };
}

async function createCustomerSession(customer) {
  const issuedAt = new Date();
  const expiresAt = new Date(issuedAt.getTime() + ACCESS_TOKEN_TTL_MS);
  const accessToken = jwt.sign(
    {
      sub: String(customer._id),
      username: customer.username,
      email: customer.email,
    },
    env.jwtSecret,
    {
      expiresIn: ACCESS_TOKEN_TTL_SECONDS,
    },
  );

  customer.lastLoginAt = issuedAt;
  await customer.save();

  return {
    token: {
      accessToken,
      tokenType: "Bearer",
      expiresInMs: ACCESS_TOKEN_TTL_MS,
      expiresAt: expiresAt.toISOString(),
    },
    session: {
      issuedAt: issuedAt.toISOString(),
      expiresAt: expiresAt.toISOString(),
    },
    customer: buildCustomerPayload(customer),
  };
}

async function registerCustomer({ username, email, password, phoneNumber = "" }) {
  const normalizedUsername = normalizeLogin(username);
  const normalizedEmail = normalizeEmail(email);
  const passwordErrors = getPasswordValidationErrors(password);

  if (passwordErrors.length > 0) {
    throw createAuthError({
      status: 400,
      code: "VALIDATION_ERROR",
      message: "Password does not meet security requirements.",
      details: { errors: passwordErrors },
    });
  }

  const existingCustomer = await Customer.findOne({
    $or: [{ username: normalizedUsername }, { email: normalizedEmail }],
  }).lean();

  if (existingCustomer) {
    const duplicateField =
      existingCustomer.username === normalizedUsername ? "username" : "email";

    throw createAuthError({
      status: 409,
      code: "CONFLICT",
      message: `Customer ${duplicateField} already exists.`,
      details: { field: duplicateField },
    });
  }

  let customer;
  try {
    customer = await Customer.create({
      username: normalizedUsername,
      email: normalizedEmail,
      password,
      phoneNumber: normalizeLogin(phoneNumber),
    });
  } catch (error) {
    const mapped = mapDuplicateCustomerCreateError(error, {
      fallbackMessage: "Customer username or email already exists.",
    });

    if (mapped) {
      throw mapped;
    }

    throw error;
  }

  return await createCustomerSession(customer);
}

async function getCustomerCancellationLoginNotice(customerId) {
  const rows = await BookingSeat.find({
    customer: customerId,
    status: BOOKING_SEAT_STATUS.SOLD,
  })
    .populate({
      path: "screening",
      select: "startAt status movie",
      populate: [{ path: "movie", select: "title" }],
    })
    .sort({ createdAt: -1, _id: -1 })
    .limit(30)
    .lean();

  const now = new Date();
  const cancelledFutureBooking = rows.find((row) => {
    const screening = row?.screening;
    if (!screening || screening.status !== SCREENING_STATUS.CANCELLED) {
      return false;
    }

    const startAtDate = new Date(screening.startAt);
    return Number.isFinite(startAtDate.getTime()) && startAtDate >= now;
  });

  if (!cancelledFutureBooking) {
    return null;
  }

  const movieTitle =
    cancelledFutureBooking?.screening?.movie?.title || "your selected movie";
  const screeningStartAt = cancelledFutureBooking?.screening?.startAt;
  const screeningDateTime = screeningStartAt
    ? new Date(screeningStartAt).toLocaleString("en-SG", {
        dateStyle: "medium",
        timeStyle: "short",
      })
    : "the scheduled time";

  return {
    type: "screening_cancelled",
    title: "Screening Cancelled",
    message: `We're so sorry that your booking (${movieTitle}, ${screeningDateTime}) has been cancelled due to unforeseen circumstances. Full refund will be made within 3–5 business days. 
    If you have any questions or concerns, please contact us at support@cinevillage.com. We apologize for the inconvenience and thank you for your understanding.`,
  };
}

async function loginCustomer({ login, password }) {
  const normalizedLogin = normalizeLogin(login);
  const isEmailLogin = normalizedLogin.includes("@");

  const customer = isEmailLogin
    ? await Customer.getCustomerByEmail(normalizedLogin)
    : await Customer.getCustomerByUsername(normalizedLogin);

  if (!customer || !customer.isActive) {
    throw createAuthError({
      status: 401,
      code: "INVALID_CREDENTIALS",
      message: "Invalid username/email or password.",
    });
  }

  const isPasswordValid = await customer.comparePassword(password);
  if (!isPasswordValid) {
    throw createAuthError({
      status: 401,
      code: "INVALID_CREDENTIALS",
      message: "Invalid username/email or password.",
    });
  }

  const session = await createCustomerSession(customer);
  const cancellationNotice = await getCustomerCancellationLoginNotice(customer._id);

  if (!cancellationNotice) {
    return session;
  }

  return {
    ...session,
    notices: [cancellationNotice],
  };
}

async function authenticateCustomerAccessToken(rawToken) {
  const token = String(rawToken || "").trim();
  if (!token) {
    return null;
  }

  let payload;
  try {
    payload = jwt.verify(token, env.jwtSecret);
  } catch (error) {
    if (
      error?.name === "TokenExpiredError" ||
      error?.name === "JsonWebTokenError" ||
      error?.name === "NotBeforeError"
    ) {
      return null;
    }

    throw error;
  }

  const customerId = String(payload?.sub || "");
  if (!customerId) {
    return null;
  }

  return await Customer.findOne({
    _id: customerId,
    isActive: true,
  });
}

async function deactivateCustomerAccount(customerId) {
  const id = String(customerId || "").trim();
  if (!id) {
    throw createAuthError({
      status: 400,
      code: "VALIDATION_ERROR",
      message: "Customer id is required.",
    });
  }

  const customer = await Customer.findById(id);
  if (!customer || !customer.isActive) {
    throw createAuthError({
      status: 404,
      code: "NOT_FOUND",
      message: "Customer not found.",
    });
  }

  // Keep soft-delete semantics while releasing unique username/email
  // so the customer can sign up again with the original credentials.
  const now = Date.now();
  const suffix = `${String(customer._id)}_${now}`;
  customer.username = `deleted_${suffix}`;
  customer.email = `deleted_${suffix}@deactivated.local`;
  customer.isActive = false;
  await customer.save();
}

module.exports = {
  ACCESS_TOKEN_TTL_MS,
  registerCustomer,
  loginCustomer,
  authenticateCustomerAccessToken,
  deactivateCustomerAccount,
};
