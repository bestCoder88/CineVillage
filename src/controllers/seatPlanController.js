const SeatPlan = require("../models/SeatPlan");
const Hall = require("../models/Hall");
const { validateAndNormalizeSeatRows } = require("../utils/seatRows");
const {
  isValidObjectId,
  renderForm,
  renderErrorPage,
  isDuplicateKeyError,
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
    serializedSeatRows: JSON.stringify(seatRows).replace(/</g, "\\u003c"),
  };
}

exports.listSeatPlans = async (req, res) => {
  try {
    const seatPlans = await SeatPlan.find().sort({ createdAt: -1 });
    res.render("seat-plans/list", {
      seatPlans,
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

exports.editForm = async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return renderErrorPage(res, {
      statusCode: 404,
      title: "Not Found",
      message: "Seat plan not found",
    });
  }

  try {
    const plan = await SeatPlan.findById(req.params.id);

    if (!plan) {
      return renderErrorPage(res, {
        statusCode: 404,
        title: "Not Found",
        message: "Seat plan not found",
      });
    }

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
  } catch (error) {
    console.error("Error fetching seat plan:", error);
    return renderErrorPage(res, {
      statusCode: 500,
      title: "Error",
      message: "Failed to fetch seat plan",
    });
  }
};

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
