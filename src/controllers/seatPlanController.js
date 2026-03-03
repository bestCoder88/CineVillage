const SeatPlan = require("../models/SeatPlan");
const Hall = require("../models/Hall");
const { validateAndNormalizeSeatRows } = require("../utils/seatRows");
const {
  isValidObjectId,
  renderForm,
  renderErrorPage,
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

exports.listSeatPlans = async (req, res) => {
  try {
    const { q, usage } = req.query;
    const searchTerm = typeof q === "string" ? q.trim() : "";
    const selectedUsage = ["in-use", "unused", "all"].includes(usage)
      ? usage
      : "all";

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

    res.render("seat-plans/list", {
      seatPlans: filteredPlans,
      allSeatPlanNames,
      filters: { q: searchTerm, usage: selectedUsage },
      summary: {
        inUse: inUsePlans,
        unused: unusedPlans,
        totalSeats: totalSeatsAcross,
      },
      username: req.session.username,
    });
  } catch (error) {
    console.error("Error fetching seat plans:", error);
    return renderErrorPage(res, {
      statusCode: 500,
      title: "Error",
      message: "Failed to fetch seat plans",
    });
  }
};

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
    return sum + row.seats.filter((seat) => seat.type === "wheelchair").length;
  }, 0);

  return res.render("seat-plans/view", {
    plan,
    assignedHalls,
    accessibleSeats,
    username: req.session.username,
  });
});

exports.createSeatPlan = async (req, res) => {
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

  try {
    await SeatPlan.create({
      name: normalizedName,
      seatRows: normalizedSeatRows,
    });

    return res.redirect("/seat-plans");
  } catch (error) {
    console.error("Error creating seat plan:", error);

    if (isDuplicateKeyError(error)) {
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

    return renderErrorPage(res, {
      statusCode: 500,
      title: "Error",
      message: "Failed to create seat plan",
    });
  }
};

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

exports.updateSeatPlan = async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return renderErrorPage(res, {
      statusCode: 404,
      title: "Not Found",
      message: "Seat plan not found",
    });
  }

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

  try {
    const updatedPlan = await SeatPlan.findByIdAndUpdate(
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

    if (!updatedPlan) {
      return renderErrorPage(res, {
        statusCode: 404,
        title: "Not Found",
        message: "Seat plan not found",
      });
    }

    return res.redirect("/seat-plans");
  } catch (error) {
    console.error("Error updating seat plan:", error);

    if (isDuplicateKeyError(error)) {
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

    return renderErrorPage(res, {
      statusCode: 500,
      title: "Error",
      message: "Failed to update seat plan",
    });
  }
};

exports.deleteSeatPlan = async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return renderErrorPage(res, {
      statusCode: 404,
      title: "Not Found",
      message: "Seat plan not found",
    });
  }

  try {
    const inUse = await Hall.exists({ seatPlan: req.params.id });

    if (inUse) {
      return renderErrorPage(res, {
        statusCode: 400,
        title: "Seat Plan In Use",
        message:
          "This seat plan is assigned to one or more halls and cannot be deleted.",
      });
    }

    const deletedPlan = await SeatPlan.findByIdAndDelete(req.params.id);

    if (!deletedPlan) {
      return renderErrorPage(res, {
        statusCode: 404,
        title: "Not Found",
        message: "Seat plan not found",
      });
    }

    return res.redirect("/seat-plans");
  } catch (error) {
    console.error("Error deleting seat plan:", error);
    return renderErrorPage(res, {
      statusCode: 500,
      title: "Error",
      message: "Failed to delete seat plan",
    });
  }
};
