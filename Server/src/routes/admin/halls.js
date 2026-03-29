const express = require("express");
const hallController = require("../../controllers/admin/hallController");

const router = express.Router();

// List all halls
router.get("/", hallController.listHalls);

// Show create form
router.get("/create", hallController.createForm);

// Show hall detail
router.get("/:id/view", hallController.viewHall);

// Create new hall
router.post("/", hallController.createHall);

// Show edit form
router.get("/:id/edit", hallController.editForm);

// Update hall
router.post("/:id", hallController.updateHall);

// Delete hall
router.post("/:id/delete", hallController.deleteHall);

module.exports = router;
