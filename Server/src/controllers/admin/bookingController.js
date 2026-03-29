const { asyncHandler } = require("../../utils/controllerHelpers");
const {
  getBookingsListData,
  getBookingDetailBySeatId,
} = require("../../services/bookingService");

exports.listBookings = asyncHandler(async (req, res) => {
  const listData = await getBookingsListData(req.query);

  return res.render("bookings/list", {
    username: req.session.username,
    ...listData,
  });
});

exports.viewBooking = asyncHandler(async (req, res) => {
  const booking = await getBookingDetailBySeatId(req.params.id);

  return res.render("bookings/view", {
    username: req.session.username,
    booking,
  });
});
