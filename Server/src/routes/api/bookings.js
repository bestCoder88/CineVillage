const express = require("express");
const bookingApiController = require("../../controllers/api/bookingApiController");
const requireApiAuth = require("../../middlewares/requireApiAuth");

const router = express.Router();

router.post("/", requireApiAuth, bookingApiController.createBooking);
router.get("/", requireApiAuth, bookingApiController.listMyBookings);
router.get("/:id", requireApiAuth, bookingApiController.getBookingById);
router.patch("/:id", requireApiAuth, bookingApiController.updateBooking);

module.exports = router;
