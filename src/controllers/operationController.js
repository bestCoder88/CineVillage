const { renderForm, asyncHandler } = require("../utils/controllerHelpers");
const { AUDIT_ACTIONS, ENTITY_TYPES } = require("../config/constants");
const { appendAuditLog } = require("../services/auditLogService");
const {
  getOperationConfig,
  saveOperationWeeklyHours,
  parseWeeklyHoursInput,
  mapWeeklyHoursForView,
} = require("../services/operationsService");

exports.showOperations = asyncHandler(async (req, res) => {
  const config = await getOperationConfig();
  const successMessage =
    req.query && req.query.saved === "1"
      ? "Operating hours updated successfully."
      : "";

  return renderForm(
    res,
    "operations/index",
    {
      username: req.session.username,
      errors: [],
      successMessage,
      weeklyHours: mapWeeklyHoursForView(config.weeklyHours),
    },
    200,
  );
});

exports.updateOperations = asyncHandler(async (req, res) => {
  const { errors, weeklyHours } = parseWeeklyHoursInput(req.body);

  if (errors.length > 0) {
    return renderForm(
      res,
      "operations/index",
      {
        username: req.session.username,
        errors,
        weeklyHours: mapWeeklyHoursForView(weeklyHours),
      },
      400,
    );
  }

  await saveOperationWeeklyHours(weeklyHours);
  await appendAuditLog({
    req,
    entityType: ENTITY_TYPES.OPERATIONS,
    action: AUDIT_ACTIONS.UPDATE,
    summary: "Updated weekly operating hours",
  });
  return res.redirect("/operations?saved=1");
});
