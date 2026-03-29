const AuditLog = require("../../models/AuditLog");
const { LIMITS } = require("../../config/constants");
const { asyncHandler } = require("../../utils/controllerHelpers");

exports.listAuditLogs = asyncHandler(async (req, res) => { 
  const {
    entityType = "",
    action = "",
    username = "",
    from = "",
    to = "",
  } = req.query;

  const query = {};

  if (entityType) { 
    query.entityType = entityType;
  }

  if (action) { 
    query.action = action;
  }

  if (username && typeof username === "string") { 
    query.username = { $regex: username.trim(), $options: "i" };
  }

  if (from || to) { 
    query.timestamp = {};
    if (from) {
      const fromDate = new Date(from);
      if (!Number.isNaN(fromDate.getTime())) {
        fromDate.setHours(0, 0, 0, 0);
        query.timestamp.$gte = fromDate;
      }
    }
    if (to) {
      const toDate = new Date(to);
      if (!Number.isNaN(toDate.getTime())) {
        toDate.setHours(23, 59, 59, 999);
        query.timestamp.$lte = toDate;
      }
    }
    if (Object.keys(query.timestamp).length === 0) {
      delete query.timestamp;
    }
  }

  const logs = await AuditLog.find(query)
    .sort({ timestamp: -1 })
    .limit(LIMITS.AUDIT_LOG_MAX);

  return res.render("settings/audit-log", {
    username: req.session.username,
    logs,
    filters: {
      entityType,
      action,
      username,
      from,
      to,
    },
  });
});
