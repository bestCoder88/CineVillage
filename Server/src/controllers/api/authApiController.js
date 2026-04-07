const { success, fail } = require("../../utils/apiResponse");
const { asyncHandler } = require("../../utils/controllerHelpers");
const {
  validateCustomerRegisterInput,
  validateCustomerLoginInput,
} = require("../../utils/inputValidators");
const {
  registerCustomer,
  loginCustomer,
} = require("../../services/customerAuthService");

function mapAuthErrorToResponse(res, error) {
  if (error && error.status && error.code) {
    return fail(res, {
      status: error.status,
      code: error.code,
      message: error.message,
      details: error.details || null,
    });
  }

  throw error;
}

// Registers a new customer account and returns auth payload on success.
exports.register = asyncHandler(async (req, res) => {
  const { errors, data } = validateCustomerRegisterInput(req.body);
  if (errors.length > 0) {
    return fail(res, {
      status: 400,
      code: "VALIDATION_ERROR",
      message: "Invalid register payload.",
      details: { errors },
    });
  }

  try {
    const result = await registerCustomer(data);
    return success(res, {
      status: 201,
      message: "Customer registered successfully.",
      data: result,
    });
  } catch (error) {
    return mapAuthErrorToResponse(res, error);
  }
});

// Authenticates a customer and returns an access token.
exports.login = asyncHandler(async (req, res) => {
  const { errors, data } = validateCustomerLoginInput(req.body);
  if (errors.length > 0) {
    return fail(res, {
      status: 400,
      code: "VALIDATION_ERROR",
      message: "Invalid login payload.",
      details: { errors },
    });
  }

  try {
    const result = await loginCustomer(data);
    return success(res, {
      message: "Login successful.",
      data: result,
    });
  } catch (error) {
    return mapAuthErrorToResponse(res, error);
  }
});

// Stateless logout endpoint that tells client to clear the stored token.
exports.logoutCurrentToken = asyncHandler(async (req, res) => {
  return success(res, {
    status: 200,
    message:
      "Logout acknowledged. Remove the Bearer token from client storage to end the session.",
    data: null,
  });
});
