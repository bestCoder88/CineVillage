const express = require("express");
const auditLogController = require("../../controllers/admin/auditLogController");

const router = express.Router();

router.get("/audit-log", auditLogController.listAuditLogs);

module.exports = router;
