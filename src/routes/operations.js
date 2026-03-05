const express = require("express");
const operationController = require("../controllers/operationController");

const router = express.Router();

router.get("/", operationController.showOperations);
router.post("/", operationController.updateOperations);

module.exports = router;
