const express = require("express");
const screeningController = require("../../controllers/admin/screeningController");

const router = express.Router();

// List all screenings (with optional filters)
router.get("/", screeningController.listScreenings);

// Show create form
router.get("/create", screeningController.createForm);

// Show screening detail
router.get("/:id/view", screeningController.viewScreening);

// Seat statuses for admin screening detail polling
router.get("/:id/seat-statuses", screeningController.getScreeningSeatStatuses);

// Create new screening
router.post("/", screeningController.createScreening);

// Show edit form
router.get("/:id/edit", screeningController.editForm);

// Update screening
router.post("/:id", screeningController.updateScreening);

// Delete screening
router.post("/:id/delete", screeningController.deleteScreening);

module.exports = router;
