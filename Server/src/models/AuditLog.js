const mongoose = require("mongoose");
const { ENTITY_TYPES, AUDIT_ACTIONS } = require("../config/constants");

const auditLogSchema = new mongoose.Schema(
  {
    timestamp: {
      type: Date,
      default: Date.now,
      index: true,
    },
    username: {
      type: String,
      required: true,
      trim: true,
    },
    entityType: {
      type: String,
      required: true,
      enum: Object.values(ENTITY_TYPES),
      index: true,
    },
    action: {
      type: String,
      required: true,
      enum: Object.values(AUDIT_ACTIONS),
      index: true,
    },
    summary: {
      type: String,
      required: true,
      trim: true,
      maxlength: 300,
    },
    entityId: {
      type: String,
      default: "",
      trim: true,
    },
  },
  {
    timestamps: false,
  },
);

const AuditLog = mongoose.model("AuditLog", auditLogSchema);

module.exports = AuditLog;
