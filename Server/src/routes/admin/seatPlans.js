const express = require("express");
const seatPlanController = require("../../controllers/admin/seatPlanController");

const router = express.Router();

router.get("/", seatPlanController.listSeatPlans);
router.get("/create", seatPlanController.createForm);
router.get("/:id", seatPlanController.viewSeatPlan);
router.post("/", seatPlanController.createSeatPlan);
router.get("/:id/edit", seatPlanController.editForm);
router.post("/:id", seatPlanController.updateSeatPlan);
router.post("/:id/delete", seatPlanController.deleteSeatPlan);

module.exports = router;
