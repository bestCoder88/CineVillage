const express = require("express");
const authApiController = require("../../controllers/api/authApiController");
const customerApiController = require("../../controllers/api/customerApiController");
const meApiController = require("../../controllers/api/meApiController");
const requireApiAuth = require("../../middlewares/requireApiAuth");

const router = express.Router();

router.post("/", authApiController.register);
router.get("/me/bookings", requireApiAuth, meApiController.getMyBookings);
router.delete("/me", requireApiAuth, customerApiController.deleteMe);

module.exports = router;
