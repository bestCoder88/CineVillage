const jwt = require("jsonwebtoken");
const Customer = require("../models/Customer");
const { TIME } = require("../config/constants");
const { env } = require("../config/env");

const ACCESS_TOKEN_TTL_MS = 7 * TIME.ONE_DAY_MS;
const ACCESS_TOKEN_TTL_SECONDS = Math.floor(ACCESS_TOKEN_TTL_MS / 1000);

function createAuthError({ status, code, message, details = null }) {
  const error = new Error(message);
  error.status = status;
  error.code = code;
  error.details = details;
  return error;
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

  const customer = await Customer.create({
    username: normalizedUsername,
    email: normalizedEmail,
    password,
    phoneNumber: normalizeLogin(phoneNumber),
  });

  return await createCustomerSession(customer);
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

  return await createCustomerSession(customer);
}

async function authenticateCustomerAccessToken(rawToken) {
  const token = String(rawToken || "").trim();
  if (!token) {
    return null;
  }

  try {
    const payload = jwt.verify(token, env.jwtSecret);
    const customerId = String(payload.sub || "");
    if (!customerId) {
      return null;
    }

    return await Customer.findOne({
      _id: customerId,
      isActive: true,
    });
  } catch (error) {
    return null;
  }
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
