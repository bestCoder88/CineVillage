const { renderForm, asyncHandler } = require("../../utils/controllerHelpers");
const { AUDIT_ACTIONS, ENTITY_TYPES } = require("../../config/constants");
const { appendAuditLog } = require("../../services/auditLogService");
const {
  getOperationConfig,
  saveOperationWeeklyHours,
  parseWeeklyHoursInput,
  parseTicketPricingInput,
  mapWeeklyHoursForView,
  normalizeTicketPricing,
  validateOperatingHoursChange,
} = require("../../services/operationsService");

exports.showOperations = asyncHandler(async (req, res) => {
  const config = await getOperationConfig();
  const successMessage =
    req.query && req.query.saved === "1"
      ? "Operations settings updated successfully."
      : "";

  return renderForm(
    res,
    "operations/index",
    {
      username: req.session.username,
      errors: [],
      successMessage,
      weeklyHours: mapWeeklyHoursForView(config.weeklyHours),
      ticketPricing: normalizeTicketPricing(config.ticketPricing),
      conflictingScreenings: [],
    },
    200,
  );
});

exports.updateOperations = asyncHandler(async (req, res) => {
  const { errors: weeklyHoursErrors, weeklyHours } = parseWeeklyHoursInput(
    req.body,
  );
  const { errors: ticketPricingErrors, ticketPricing } = parseTicketPricingInput(
    req.body,
  );
  const errors = [...weeklyHoursErrors, ...ticketPricingErrors];

  if (errors.length > 0) {
    return renderForm(
      res,
      "operations/index",
      {
        username: req.session.username,
        errors,
        successMessage: "",
        weeklyHours: mapWeeklyHoursForView(weeklyHours),
        ticketPricing: normalizeTicketPricing(ticketPricing),
      },
      400,
    );
  }

  // Validate that new hours don't conflict with ongoing/future screenings
  const { isValid, conflictingScreenings } =
    await validateOperatingHoursChange(weeklyHours);

  if (!isValid) {
    const conflictErrors = [
      "Cannot update operating hours: the following screenings would fall outside the new hours:",
    ];

    conflictingScreenings.forEach((screening) => {
      const timeStr = new Date(screening.startAt).toLocaleString("en-GB", {
        dateStyle: "short",
        timeStyle: "short",
      });
      const status = screening.isOngoing ? "(ONGOING)" : "(SCHEDULED)";
      conflictErrors.push(
        `${status} "${screening.movieTitle}" in ${screening.hallName} at ${timeStr}`,
      );
    });

    conflictErrors.push(
      "Please reschedule or cancel these screenings before changing operating hours.",
    );

    return renderForm(
      res,
      "operations/index",
      {
        username: req.session.username,
        errors: conflictErrors,
        successMessage: "",
        weeklyHours: mapWeeklyHoursForView(weeklyHours),
        ticketPricing: normalizeTicketPricing(ticketPricing),
        conflictingScreenings,
      },
      400,
    );
  }

  await saveOperationWeeklyHours(weeklyHours, ticketPricing);
  await appendAuditLog({
    req,
    entityType: ENTITY_TYPES.OPERATIONS,
    action: AUDIT_ACTIONS.UPDATE,
    summary: "Updated weekly operating hours and ticket pricing",
  });
  return res.redirect("/operations?saved=1");
});
