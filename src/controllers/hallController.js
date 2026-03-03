const Hall = require("../models/Hall");
const SeatPlan = require("../models/SeatPlan");
const Screening = require("../models/Screening");
const { validateHallInput } = require("../utils/inputValidators");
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
    ? { $or: [{ isAvailable: true }, { _id: selectedSeatPlanId }] }
    : { isAvailable: true };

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
    query.isAvailable = true;
  }

  return SeatPlan.findOne(query);
}

exports.listHalls = async (req, res) => {
  try {
    const { q, status } = req.query;
    const searchTerm = typeof q === "string" ? q.trim() : "";
    const statusFilter = status || "active";

    // Fetch all hall names for the dropdown
    const allHalls = await Hall.find().select("name").sort({ name: 1 }).lean();
    const allHallNames = allHalls.map((h) => h.name);

    const query = {};
    if (searchTerm) {
      query.name = { $regex: escapeRegex(searchTerm), $options: "i" };
    }
    if (statusFilter === "active") {
      query.underMaintenance = false;
    } else if (statusFilter === "maintenance") {
      query.underMaintenance = true;
    }

    const halls = await Hall.find(query)
      .populate("seatPlan", "name totalSeats seatRows")
      .sort({ name: 1 });

    const now = new Date();
    const startOfToday = new Date(now);
    startOfToday.setHours(0, 0, 0, 0);
    const endOfToday = new Date(now);
    endOfToday.setHours(23, 59, 59, 999);

    const hallIds = halls.map((hall) => hall._id);
    const todayScreeningsByHallId = {};

    if (hallIds.length > 0) {
      const todayScreeningCounts = await Screening.aggregate([
        {
          $match: {
            hall: { $in: hallIds },
            $and: [
              { startAt: { $lte: endOfToday } },
              { endAt: { $gte: startOfToday } },
            ],
          },
        },
        {
          $group: {
            _id: "$hall",
            count: { $sum: 1 },
          },
        },
      ]);

      todayScreeningCounts.forEach((entry) => {
        todayScreeningsByHallId[String(entry._id)] = entry.count;
      });
    }

    const hallsWithMetadata = halls.map((hall) => ({
      ...(hall.toObject ? hall.toObject() : hall),
      todayScreeningsCount: todayScreeningsByHallId[String(hall._id)] || 0,
    }));

    const activeHalls = halls.filter((h) => !h.underMaintenance).length;
    const maintenanceHalls = halls.filter((h) => h.underMaintenance).length;
    const totalSeatsAcross = halls.reduce(
      (sum, hall) => sum + (hall.seatPlan?.totalSeats || 0),
      0,
    );

    res.render("halls/list", {
      halls: hallsWithMetadata,
      allHallNames,
      filters: { q: searchTerm, status: statusFilter },
      summary: {
        active: activeHalls,
        underMaintenance: maintenanceHalls,
        totalSeats: totalSeatsAcross,
      },
      username: req.session.username,
    });
  } catch (error) {
    console.error("Error fetching halls:", error);
    return renderErrorPage(res, {
      statusCode: 500,
      title: "Error",
      message: "Failed to fetch halls",
    });
  }
};

exports.viewHall = asyncHandler(async (req, res) => {
  const hall = await requireEntity(Hall, req.params.id, "Hall", {
    populate: { path: "seatPlan", select: "name totalSeats seatRows" },
  });

  // Calculate wheelchair seats
  let wheelchairSeats = 0;
  if (hall.seatPlan && hall.seatPlan.seatRows) {
    wheelchairSeats = hall.seatPlan.seatRows.reduce((sum, row) => {
      return (
        sum + row.seats.filter((seat) => seat.type === "wheelchair").length
      );
    }, 0);
  }

  return res.render("halls/view", {
    hall,
    wheelchairSeats,
    username: req.session.username,
  });
});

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
  const { errors, data, formData } = validateHallInput(req.body, {
    isValidObjectId,
  });

  const seatPlans = await loadSeatPlans();

  if (errors.length > 0) {
    return renderForm(
      res,
      "halls/form",
      buildFormState({
        hall: null,
        req,
        errors,
        hallName: formData.hallName,
        seatPlans,
        selectedSeatPlanId: formData.selectedSeatPlanId,
      }),
      400,
    );
  }

  try {
    const seatPlan = await findAssignableSeatPlan(data.seatPlanId);

    if (!seatPlan) {
      return renderForm(
        res,
        "halls/form",
        buildFormState({
          hall: null,
          req,
          errors: ["Selected seat plan is unavailable."],
          hallName: formData.hallName,
          seatPlans,
          selectedSeatPlanId: formData.selectedSeatPlanId,
        }),
        400,
      );
    }

    await Hall.create({
      name: data.name,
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
          hallName: formData.hallName,
          seatPlans,
          selectedSeatPlanId: formData.selectedSeatPlanId,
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

exports.editForm = asyncHandler(async (req, res) => {
  const hall = await requireEntity(Hall, req.params.id, "Hall");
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
});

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

  const { errors, data, formData } = validateHallInput(req.body, {
    isValidObjectId,
  });

  const hallStub = {
    _id: req.params.id,
    seatPlan: data.seatPlanId || hall.seatPlan,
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
        hallName: formData.hallName,
        seatPlans,
        selectedSeatPlanId: formData.selectedSeatPlanId,
      }),
      400,
    );
  }

  try {
    const seatPlan = await findAssignableSeatPlan(data.seatPlanId, {
      allowInactive: String(hall.seatPlan) === String(data.seatPlanId),
    });

    if (!seatPlan) {
      return renderForm(
        res,
        "halls/form",
        buildFormState({
          hall: hallStub,
          req,
          errors: ["Selected seat plan is unavailable."],
          hallName: formData.hallName,
          seatPlans,
          selectedSeatPlanId: formData.selectedSeatPlanId,
        }),
        400,
      );
    }

    const updatedHall = await Hall.findByIdAndUpdate(
      req.params.id,
      {
        name: data.name,
        seatPlan: seatPlan._id,
        underMaintenance: data.underMaintenance,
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
          hallName: formData.hallName,
          seatPlans,
          selectedSeatPlanId: formData.selectedSeatPlanId,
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
