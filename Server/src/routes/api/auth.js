const express = require("express");
const authApiController = require("../../controllers/api/authApiController");
const requireApiAuth = require("../../middlewares/requireApiAuth");

const router = express.Router();

router.post("/tokens", authApiController.login);
router.delete("/tokens/current", requireApiAuth, authApiController.logoutCurrentToken);

module.exports = router;
