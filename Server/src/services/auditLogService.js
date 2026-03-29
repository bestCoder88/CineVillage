const AuditLog = require("../models/AuditLog");

async function appendAuditLog({
  req,
  entityType,
  action,
  summary,
  entityId = "",
}) {
  try {
    const username =
      (req && req.session && req.session.username) || "Unknown User";

    await AuditLog.create({
      timestamp: new Date(),
      username,
      entityType,
      action,
      summary,
      entityId: entityId ? String(entityId) : "",
    });
  } catch (error) {
    // Do not block core business flow if logging fails.
    console.error("Audit log write failed:", error.message);
  }
}

module.exports = {
  appendAuditLog,
};
