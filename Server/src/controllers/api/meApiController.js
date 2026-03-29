const { success } = require("../../utils/apiResponse");

exports.getMyBookings = (req, res) => {
  return success(res, {
    message: "Stub response: get my bookings",
    data: [],
    meta: {
      stub: true,
      authRequired: true,
    },
  });
};
