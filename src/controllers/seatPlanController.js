const SeatPlan = require("../models/SeatPlan");
const Hall = require("../models/Hall");
const {
  AUDIT_ACTIONS,
  ENTITY_TYPES,
  SEAT_TYPES,
} = require("../config/constants");
const { appendAuditLog } = require("../services/auditLogService");
const { validateAndNormalizeSeatRows } = require("../utils/seatRows");
const {
  renderForm,
  isDuplicateKeyError,
  escapeRegex,
  asyncHandler,
  requireEntity,
} = require("../utils/controllerHelpers");

function buildFormState({
  plan = null,
  req,
  errors = [],
  planName = "",
  seatRows = [],
}) {
  return {
    plan,
    username: req.session.username,
    errors,
    planName,
    previewRows: seatRows,
    serializedSeatRows: JSON.stringify(seatRows).replace(/</g, "\\u003c"),
  };
}

exports.listSeatPlans = asyncHandler(async (req, res) => {
  const { q, usage, deleteError } = req.query;
  const searchTerm = typeof q === "string" ? q.trim() : "";
  const selectedUsage = ["in-use", "unused", "all"].includes(usage)
    ? usage
    : "all";
  const deleteMessage =
    deleteError === "in-use"
      ? "This seat plan is currently assigned to one or more halls and cannot be deleted."
      : "";

  // Fetch all seat plan names for the dropdown
  const allSeatPlans = await SeatPlan.find()
    .select("name")
    .sort({ name: 1 })
    .lean();
  const allSeatPlanNames = allSeatPlans.map((p) => p.name);

  const query = {};
  if (searchTerm) {
    query.name = { $regex: escapeRegex(searchTerm), $options: "i" };
  }

  const seatPlans = await SeatPlan.find(query).sort({ name: 1 });

  const seatPlanIds = seatPlans.map((plan) => plan._id);
  const usageByPlanId = {};

  if (seatPlanIds.length > 0) {
    const hallsUsage = await Hall.aggregate([
      {
        $match: {
          seatPlan: { $in: seatPlanIds },
        },
      },
      {
        $group: {
          _id: "$seatPlan",
          hallNames: { $push: "$name" },
          count: { $sum: 1 },
        },
      },
    ]);

    hallsUsage.forEach((entry) => {
      usageByPlanId[String(entry._id)] = {
        count: entry.count,
        hallNames: entry.hallNames,
      };
    });
  }

  const plansWithMetadata = seatPlans.map((plan) => {
    const usage = usageByPlanId[String(plan._id)] || {
      count: 0,
      hallNames: [],
    };
    return {
      ...(plan.toObject ? plan.toObject() : plan),
      usedBy: usage.hallNames,
      usageCount: usage.count,
      isInUse: usage.count > 0,
    };
  });

  const inUsePlans = plansWithMetadata.filter((p) => p.isInUse).length;
  const unusedPlans = plansWithMetadata.filter((p) => !p.isInUse).length;
  const totalSeatsAcross = seatPlans.reduce(
    (sum, plan) => sum + plan.totalSeats,
    0,
  );

  // Filter by usage tab
  let filteredPlans = plansWithMetadata;
  if (selectedUsage === "in-use") {
    filteredPlans = plansWithMetadata.filter((p) => p.isInUse);
  } else if (selectedUsage === "unused") {
    filteredPlans = plansWithMetadata.filter((p) => !p.isInUse);
  }

  return res.render("seat-plans/list", {
    seatPlans: filteredPlans,
    allSeatPlanNames,
    filters: { q: searchTerm, usage: selectedUsage },
    deleteMessage,
    summary: {
      inUse: inUsePlans,
      unused: unusedPlans,
      totalSeats: totalSeatsAcross,
    },
    username: req.session.username,
  });
});

exports.createForm = (req, res) => {
  return renderForm(
    res,
    "seat-plans/form",
    buildFormState({
      plan: null,
      req,
      planName: "",
      seatRows: [],
    }),
  );
};

exports.viewSeatPlan = asyncHandler(async (req, res) => {
  const plan = await requireEntity(SeatPlan, req.params.id, "Seat plan");

  const assignedHalls = await Hall.find({ seatPlan: plan._id })
    .select("name underMaintenance")
    .sort({ name: 1 });

  const accessibleSeats = plan.seatRows.reduce((sum, row) => {
    return (
      sum +
      row.seats.filter((seat) => seat.type === SEAT_TYPES.WHEELCHAIR).length
    );
  }, 0);

  return res.render("seat-plans/view", {
    plan,
    assignedHalls,
    accessibleSeats,
    username: req.session.username,
  });
});

exports.createSeatPlan = asyncHandler(async (req, res) => {
  const { name, seatRows: rawSeatRows } = req.body;
  const normalizedName = typeof name === "string" ? name.trim() : "";

  // Orchestrated validation: parse, validate, and normalize in one call
  const { errors: seatRowErrors, normalizedSeatRows } =
    validateAndNormalizeSeatRows(rawSeatRows);
  const validationErrors = [...seatRowErrors];

  if (!normalizedName) {
    validationErrors.unshift("Seat plan name is required.");
  }

  if (validationErrors.length > 0) {
    // Parse for display purposes only (may be invalid)
    let displaySeatRows = [];
    try {
      displaySeatRows = rawSeatRows ? JSON.parse(rawSeatRows) : [];
    } catch (e) {
      displaySeatRows = [];
    }

    return renderForm(
      res,
      "seat-plans/form",
      buildFormState({
        plan: null,
        req,
        errors: validationErrors,
        planName: normalizedName,
        seatRows: displaySeatRows,
      }),
      400,
    );
  }

  let createdPlan;
  try {
    createdPlan = await SeatPlan.create({
      name: normalizedName,
      seatRows: normalizedSeatRows,
    });
  } catch (error) {
    if (!isDuplicateKeyError(error)) {
      throw error;
    }

    return renderForm(
      res,
      "seat-plans/form",
      buildFormState({
        plan: null,
        req,
        errors: ["A seat plan with this name already exists."],
        planName: normalizedName,
        seatRows: normalizedSeatRows,
      }),
      400,
    );
  }

  await appendAuditLog({
    req,
    entityType: ENTITY_TYPES.SEAT_PLAN,
    action: AUDIT_ACTIONS.CREATE,
    entityId: createdPlan._id,
    summary: `Created seat plan "${createdPlan.name}"`,
  });

  return res.redirect("/seat-plans");
});

exports.editForm = asyncHandler(async (req, res) => {
  const plan = await requireEntity(SeatPlan, req.params.id, "Seat plan");

  return renderForm(
    res,
    "seat-plans/form",
    buildFormState({
      plan,
      req,
      planName: plan.name,
      seatRows: plan.seatRows,
    }),
  );
});

exports.updateSeatPlan = asyncHandler(async (req, res) => {
  await requireEntity(SeatPlan, req.params.id, "Seat plan");
  const { name, seatRows: rawSeatRows } = req.body;
  const normalizedName = typeof name === "string" ? name.trim() : "";

  // Orchestrated validation: parse, validate, and normalize in one call
  const { errors: seatRowErrors, normalizedSeatRows } =
    validateAndNormalizeSeatRows(rawSeatRows);
  const validationErrors = [...seatRowErrors];
  const planStub = { _id: req.params.id };

  if (!normalizedName) {
    validationErrors.unshift("Seat plan name is required.");
  }

  if (validationErrors.length > 0) {
    // Parse for display purposes only (may be invalid)
    let displaySeatRows = [];
    try {
      displaySeatRows = rawSeatRows ? JSON.parse(rawSeatRows) : [];
    } catch (e) {
      displaySeatRows = [];
    }

    return renderForm(
      res,
      "seat-plans/form",
      buildFormState({
        plan: planStub,
        req,
        errors: validationErrors,
        planName: normalizedName,
        seatRows: displaySeatRows,
      }),
      400,
    );
  }

  let updatedPlan;
  try {
    updatedPlan = await SeatPlan.findByIdAndUpdate(
      req.params.id,
      {
        name: normalizedName,
        seatRows: normalizedSeatRows,
      },
      {
        new: true,
        runValidators: true,
      },
    );
  } catch (error) {
    if (!isDuplicateKeyError(error)) {
      throw error;
    }

    return renderForm(
      res,
      "seat-plans/form",
      buildFormState({
        plan: planStub,
        req,
        errors: ["A seat plan with this name already exists."],
        planName: normalizedName,
        seatRows: normalizedSeatRows,
      }),
      400,
    );
  }

  await appendAuditLog({
    req,
    entityType: ENTITY_TYPES.SEAT_PLAN,
    action: AUDIT_ACTIONS.UPDATE,
    entityId: updatedPlan._id,
    summary: `Updated seat plan "${updatedPlan.name}"`,
  });

  return res.redirect("/seat-plans");
});

exports.deleteSeatPlan = asyncHandler(async (req, res) => {
  const plan = await requireEntity(SeatPlan, req.params.id, "Seat plan");

  const inUse = await Hall.exists({ seatPlan: plan._id });
  if (inUse) {
    return res.redirect("/seat-plans?deleteError=in-use");
  }

  await SeatPlan.findByIdAndDelete(plan._id);

  await appendAuditLog({
    req,
    entityType: ENTITY_TYPES.SEAT_PLAN,
    action: AUDIT_ACTIONS.DELETE,
    entityId: plan._id,
    summary: `Deleted seat plan "${plan.name}"`,
  });

  return res.redirect("/seat-plans");
});
