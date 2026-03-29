const { fail } = require("../utils/apiResponse");
const {
  authenticateCustomerAccessToken,
} = require("../services/customerAuthService");

async function requireApiAuth(req, res, next) {
  const authHeader = req.headers.authorization || "";
  const hasBearerToken = authHeader.startsWith("Bearer ") && authHeader.length > 7;

  if (!hasBearerToken) {
    return fail(res, {
      status: 401,
      code: "UNAUTHORIZED",
      message: "Authentication required. Provide Bearer token.",
    });
  }

  const token = authHeader.slice(7).trim();
  const customer = await authenticateCustomerAccessToken(token);
  if (!customer) {
    return fail(res, {
      status: 401,
      code: "UNAUTHORIZED",
      message: "Invalid or expired Bearer token.",
    });
  }

  req.user = {
    id: String(customer._id),
    username: customer.username,
    email: customer.email,
    userType: "customer",
  };

  req.apiCustomer = req.user;

  return next();
}

module.exports = requireApiAuth;
