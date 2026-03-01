const Hall = require("../models/Hall");
const SeatPlan = require("../models/SeatPlan");
const Screening = require("../models/Screening");
const {
  isValidObjectId,
  renderForm,
  renderErrorPage,
  isDuplicateKeyError,
} = require("../utils/controllerHelpers");

function buildFormState({
  hall = null,
  req,
  errors = [],
  hallName = "",
  seatPlans = [],
  selectedSeatPlanId = "",
}) {
  return {
    hall,
    username: req.session.username,
    errors,
    hallName,
    seatPlans,
    selectedSeatPlanId,
  };
}

async function loadSeatPlans(selectedSeatPlanId = null) {
  const query = selectedSeatPlanId
    ? { $or: [{ isActive: true }, { _id: selectedSeatPlanId }] }
    : { isActive: true };

  return SeatPlan.find(query).sort({ name: 1 });
}

async function findAssignableSeatPlan(
  seatPlanId,
  { allowInactive = false } = {},
) {
  if (!seatPlanId) {
    return null;
  }

  const query = { _id: seatPlanId };

  if (!allowInactive) {
    query.isActive = true;
  }

  return SeatPlan.findOne(query);
}

exports.listHalls = async (req, res) => {
  try {
    const halls = await Hall.find()
      .populate("seatPlan", "name totalSeats isActive")
      .sort({ createdAt: -1 });

    res.render("halls/list", { halls, username: req.session.username });
  } catch (error) {
    console.error("Error fetching halls:", error);
    return renderErrorPage(res, {
      statusCode: 500,
      title: "Error",
      message: "Failed to fetch halls",
    });
  }
};

exports.viewHall = async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return renderErrorPage(res, {
      statusCode: 404,
      title: "Not Found",
      message: "Hall not found",
    });
  }

  try {
    const hall = await Hall.findById(req.params.id).populate(
      "seatPlan",
      "name totalSeats seatRows",
    );

    if (!hall) {
      return renderErrorPage(res, {
        statusCode: 404,
        title: "Not Found",
        message: "Hall not found",
      });
    }

    return res.render("halls/view", {
      hall,
      username: req.session.username,
    });
  } catch (error) {
    console.error("Error fetching hall:", error);
    return renderErrorPage(res, {
      statusCode: 500,
      title: "Error",
      message: "Failed to fetch hall",
    });
  }
};

exports.createForm = async (req, res) => {
  const seatPlans = await loadSeatPlans();

  return renderForm(
    res,
    "halls/form",
    buildFormState({
      hall: null,
      req,
      hallName: "",
      seatPlans,
      selectedSeatPlanId: "",
    }),
  );
};

exports.createHall = async (req, res) => {
  const { name, seatPlanId } = req.body;
  const normalizedName = typeof name === "string" ? name.trim() : "";
  const errors = [];

  if (!normalizedName) {
    errors.push("Hall name is required.");
  }

  if (!seatPlanId || !isValidObjectId(seatPlanId)) {
    errors.push("Seat plan is required.");
  }

  const seatPlans = await loadSeatPlans();

  if (errors.length > 0) {
    return renderForm(
      res,
      "halls/form",
      buildFormState({
        hall: null,
        req,
        errors,
        hallName: normalizedName,
        seatPlans,
        selectedSeatPlanId: seatPlanId || "",
      }),
      400,
    );
  }

  try {
    const seatPlan = await findAssignableSeatPlan(seatPlanId);

    if (!seatPlan) {
      return renderForm(
        res,
        "halls/form",
        buildFormState({
          hall: null,
          req,
          errors: ["Selected seat plan is unavailable."],
          hallName: normalizedName,
          seatPlans,
          selectedSeatPlanId: seatPlanId,
        }),
        400,
      );
    }

    await Hall.create({
      name: normalizedName,
      seatPlan: seatPlan._id,
      underMaintenance: false,
    });

    return res.redirect("/halls");
  } catch (error) {
    console.error("Error creating hall:", error);

    if (isDuplicateKeyError(error)) {
      return renderForm(
        res,
        "halls/form",
        buildFormState({
          hall: null,
          req,
          errors: ["A hall with this name already exists."],
          hallName: normalizedName,
          seatPlans,
          selectedSeatPlanId: seatPlanId,
        }),
        400,
      );
    }

    return renderErrorPage(res, {
      statusCode: 500,
      title: "Error",
      message: "Failed to create hall",
    });
  }
};

exports.editForm = async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return renderErrorPage(res, {
      statusCode: 404,
      title: "Not Found",
      message: "Hall not found",
    });
  }

  try {
    const hall = await Hall.findById(req.params.id);

    if (!hall) {
      return renderErrorPage(res, {
        statusCode: 404,
        title: "Not Found",
        message: "Hall not found",
      });
    }

    const seatPlans = await loadSeatPlans(hall.seatPlan);

    return renderForm(
      res,
      "halls/form",
      buildFormState({
        hall,
        req,
        hallName: hall.name,
        seatPlans,
        selectedSeatPlanId: String(hall.seatPlan),
      }),
    );
  } catch (error) {
    console.error("Error fetching hall:", error);
    return renderErrorPage(res, {
      statusCode: 500,
      title: "Error",
      message: "Failed to fetch hall",
    });
  }
};

exports.updateHall = async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return renderErrorPage(res, {
      statusCode: 404,
      title: "Not Found",
      message: "Hall not found",
    });
  }

  const hall = await Hall.findById(req.params.id);

  if (!hall) {
    return renderErrorPage(res, {
      statusCode: 404,
      title: "Not Found",
      message: "Hall not found",
    });
  }

  const { name, seatPlanId } = req.body;
  const normalizedName = typeof name === "string" ? name.trim() : "";
  const errors = [];

  if (!normalizedName) {
    errors.push("Hall name is required.");
  }

  if (!seatPlanId || !isValidObjectId(seatPlanId)) {
    errors.push("Seat plan is required.");
  }

  const hallStub = {
    _id: req.params.id,
    seatPlan: seatPlanId || hall.seatPlan,
  };
  const seatPlans = await loadSeatPlans(hall.seatPlan);

  if (errors.length > 0) {
    return renderForm(
      res,
      "halls/form",
      buildFormState({
        hall: hallStub,
        req,
        errors,
        hallName: normalizedName,
        seatPlans,
        selectedSeatPlanId: seatPlanId || "",
      }),
      400,
    );
  }

  try {
    const seatPlan = await findAssignableSeatPlan(seatPlanId, {
      allowInactive: String(hall.seatPlan) === String(seatPlanId),
    });

    if (!seatPlan) {
      return renderForm(
        res,
        "halls/form",
        buildFormState({
          hall: hallStub,
          req,
          errors: ["Selected seat plan is unavailable."],
          hallName: normalizedName,
          seatPlans,
          selectedSeatPlanId: seatPlanId,
        }),
        400,
      );
    }

    const underMaintenance =
      req.body.underMaintenance === "true" ||
      req.body.underMaintenance === true;

    const updatedHall = await Hall.findByIdAndUpdate(
      req.params.id,
      {
        name: normalizedName,
        seatPlan: seatPlan._id,
        underMaintenance,
      },
      {
        new: true,
        runValidators: true,
      },
    );

    if (!updatedHall) {
      return renderErrorPage(res, {
        statusCode: 404,
        title: "Not Found",
        message: "Hall not found",
      });
    }

    return res.redirect("/halls");
  } catch (error) {
    console.error("Error updating hall:", error);

    if (isDuplicateKeyError(error)) {
      return renderForm(
        res,
        "halls/form",
        buildFormState({
          hall: hallStub,
          req,
          errors: ["A hall with this name already exists."],
          hallName: normalizedName,
          seatPlans,
          selectedSeatPlanId: seatPlanId,
        }),
        400,
      );
    }

    return renderErrorPage(res, {
      statusCode: 500,
      title: "Error",
      message: "Failed to update hall",
    });
  }
};

exports.deleteHall = async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return renderErrorPage(res, {
      statusCode: 404,
      title: "Not Found",
      message: "Hall not found",
    });
  }

  try {
    const inUse = await Screening.exists({ hall: req.params.id });

    if (inUse) {
      return renderErrorPage(res, {
        statusCode: 400,
        title: "Hall In Use",
        message:
          "This hall has scheduled screenings and cannot be deleted. Please remove all screenings for this hall first.",
      });
    }

    const hall = await Hall.findByIdAndDelete(req.params.id);

    if (!hall) {
      return renderErrorPage(res, {
        statusCode: 404,
        title: "Not Found",
        message: "Hall not found",
      });
    }

    return res.redirect("/halls");
  } catch (error) {
    console.error("Error deleting hall:", error);
    return renderErrorPage(res, {
      statusCode: 500,
      title: "Error",
      message: "Failed to delete hall",
    });
  }
};
