const express = require("express");
const bookingController = require("../../controllers/admin/bookingController");

const router = express.Router();

router.get("/", bookingController.listBookings);
router.get("/:id/view", bookingController.viewBooking);

module.exports = router;
