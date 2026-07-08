const express = require("express");
const { success } = require("../../utils/apiResponse");
const movieRoutes = require("./movies");
const screeningRoutes = require("./screenings");
const bookingRoutes = require("./bookings");
const authRoutes = require("./auth");
const customerRoutes = require("./customers");
const requireApiAuth = require("../../middlewares/requireApiAuth");

const router = express.Router();

router.use("/auth", authRoutes);
router.use("/customers", customerRoutes);

// protected routes 
router.use(requireApiAuth);
router.get("/health", (req, res) =>
  success(res, {
    data: {
      service: "cinevillage-api",
      auth: "required",
    },
  }),
);
router.use("/movies", movieRoutes);
router.use("/screenings", screeningRoutes);
router.use("/bookings", bookingRoutes);

module.exports = router;
