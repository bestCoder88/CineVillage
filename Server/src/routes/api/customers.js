const express = require("express");
const authApiController = require("../../controllers/api/authApiController");
const customerApiController = require("../../controllers/api/customerApiController");
const requireApiAuth = require("../../middlewares/requireApiAuth");

const router = express.Router();

router.post("/", authApiController.register);
router.delete("/me", requireApiAuth, customerApiController.deleteMe);

module.exports = router;
