const Hall = require("../models/Hall");
const Screening = require("../models/Screening");
const {
  AUDIT_ACTIONS,
  ENTITY_TYPES,
  SEAT_TYPES,
} = require("../config/constants");
const { appendAuditLog } = require("../services/auditLogService");
const {
  loadSeatPlans,
  resolveAssignableSeatPlan,
  deleteHallWithRules,
} = require("../services/hallService");
const { validateHallInput } = require("../utils/inputValidators");
const {
  isValidObjectId,
  renderForm,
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

exports.listHalls = asyncHandler(async (req, res) => {
  const { q, status, deleteError } = req.query;
  const searchTerm = typeof q === "string" ? q.trim() : "";
  const statusFilter = status || "active";
  const deleteMessage =
    deleteError === "in-use"
      ? "This hall has scheduled screenings and cannot be deleted."
      : "";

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

  return res.render("halls/list", {
    halls: hallsWithMetadata,
    allHallNames,
    filters: { q: searchTerm, status: statusFilter },
    deleteMessage,
    summary: {
      active: activeHalls,
      underMaintenance: maintenanceHalls,
      totalSeats: totalSeatsAcross,
    },
    username: req.session.username,
  });
});

exports.viewHall = asyncHandler(async (req, res) => {
  const hall = await requireEntity(Hall, req.params.id, "Hall", {
    populate: { path: "seatPlan", select: "name totalSeats seatRows" },
  });

  // Calculate wheelchair seats
  let wheelchairSeats = 0;
  if (hall.seatPlan && hall.seatPlan.seatRows) {
    wheelchairSeats = hall.seatPlan.seatRows.reduce((sum, row) => {
      return (
        sum +
        row.seats.filter((seat) => seat.type === SEAT_TYPES.WHEELCHAIR).length
      );
    }, 0);
  }

  return res.render("halls/view", {
    hall,
    wheelchairSeats,
    username: req.session.username,
  });
});

exports.createForm = asyncHandler(async (req, res) => {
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
});

exports.createHall = asyncHandler(async (req, res) => {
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

  const seatPlan = await resolveAssignableSeatPlan(data.seatPlanId);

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

  try {
    await Hall.create({
      name: data.name,
      seatPlan: seatPlan._id,
      underMaintenance: false,
    });
  } catch (error) {
    if (!isDuplicateKeyError(error)) {
      throw error;
    }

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

  await appendAuditLog({
    req,
    entityType: ENTITY_TYPES.HALL,
    action: AUDIT_ACTIONS.CREATE,
    summary: `Created hall "${data.name}"`,
  });

  return res.redirect("/halls");
});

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

exports.updateHall = asyncHandler(async (req, res) => {
  const hall = await requireEntity(Hall, req.params.id, "Hall");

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

  const seatPlan = await resolveAssignableSeatPlan(data.seatPlanId, {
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

  let updatedHall;
  try {
    updatedHall = await Hall.findByIdAndUpdate(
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
  } catch (error) {
    if (!isDuplicateKeyError(error)) {
      throw error;
    }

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

  if (!updatedHall) {
    updatedHall = await requireEntity(Hall, req.params.id, "Hall");
  }

  await appendAuditLog({
    req,
    entityType: ENTITY_TYPES.HALL,
    action: AUDIT_ACTIONS.UPDATE,
    entityId: updatedHall._id,
    summary: `Updated hall "${updatedHall.name}"`,
  });

  return res.redirect("/halls");
});

exports.deleteHall = asyncHandler(async (req, res) => {
  const hall = await requireEntity(Hall, req.params.id, "Hall");
  const deletionResult = await deleteHallWithRules(hall._id);
  if (!deletionResult.deleted && deletionResult.reason === "in-use") {
    return res.redirect("/halls?deleteError=in-use");
  }
  if (!deletionResult.deleted) {
    await requireEntity(Hall, req.params.id, "Hall");
  }
  await appendAuditLog({
    req,
    entityType: ENTITY_TYPES.HALL,
    action: AUDIT_ACTIONS.DELETE,
    entityId: hall._id,
    summary: `Deleted hall "${hall.name}"`,
  });

  return res.redirect("/halls");
});
