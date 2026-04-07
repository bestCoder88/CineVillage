const { success, fail } = require("../../utils/apiResponse");
const { asyncHandler } = require("../../utils/controllerHelpers");
const { deactivateCustomerAccount } = require("../../services/customerAuthService");

function mapCustomerApiError(res, error) {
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

// Let a logged-in customer delete/deactivate their own account
exports.deleteMe = asyncHandler(async (req, res) => {
  const customerId = req.apiCustomer?.id;
  if (!customerId) {
    return fail(res, {
      status: 401,
      code: "UNAUTHORIZED",
      message: "Authentication required.",
    });
  }

  try {
    await deactivateCustomerAccount(customerId);
    return success(res, {
      status: 200,
      message: "Account deactivated successfully.",
      data: null,
    });
  } catch (error) {
    return mapCustomerApiError(res, error);
  }
});
