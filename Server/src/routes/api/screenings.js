const express = require("express");
const screeningApiController = require("../../controllers/api/screeningApiController");

const router = express.Router();

router.get("/", screeningApiController.listScreenings);
router.get("/:id", screeningApiController.getScreeningById);
router.get("/:id/seats", screeningApiController.getScreeningSeats);

module.exports = router;
