const Hall = require("../../models/Hall");
const { AUDIT_ACTIONS, ENTITY_TYPES } = require("../../config/constants");
const { appendAuditLog } = require("../../services/auditLogService");
const {
  getAllHallNames,
  getHallTypeOptions,
  getHallsWithTodayScreenings,
  calculateHallSummary,
  calculateWheelchairSeats,
  loadSeatPlans,
  resolveAssignableSeatPlan,
  hasFutureScreeningsForHall,
  deleteHallWithRules,
} = require("../../services/hallService");
const { validateHallInput } = require("../../utils/inputValidators");
const {
  isValidObjectId,
  renderForm,
  isDuplicateKeyError,
  escapeRegex,
  asyncHandler,
  requireEntity,
} = require("../../utils/controllerHelpers");

function buildFormState({
  hall = null,
  req,
  errors = [],
  hallName = "",
  hallTypes = [],
  selectedHallType = "Standard",
  seatPlans = [],
  selectedSeatPlanId = "",
}) {
  return {
    hall,
    username: req.session.username,
    errors,
    hallName,
    hallTypes,
    selectedHallType,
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

  const allHallNames = await getAllHallNames();

  const query = {};
  if (searchTerm) {
    query.name = { $regex: escapeRegex(searchTerm), $options: "i" };
  }
  if (statusFilter === "active") {
    query.underMaintenance = false;
  } else if (statusFilter === "maintenance") {
    query.underMaintenance = true;
  }

  const hallsWithMetadata = await getHallsWithTodayScreenings(query);
  const summary = calculateHallSummary(hallsWithMetadata);

  return res.render("halls/list", {
    halls: hallsWithMetadata,
    allHallNames,
    filters: { q: searchTerm, status: statusFilter },
    deleteMessage,
    summary,
    username: req.session.username,
  });
});

exports.viewHall = asyncHandler(async (req, res) => {
  const hall = await requireEntity(Hall, req.params.id, "Hall", {
    populate: { path: "seatPlan", select: "name totalSeats seatRows" },
  });

  const wheelchairSeats = calculateWheelchairSeats(hall);

  return res.render("halls/view", {
    hall,
    wheelchairSeats,
    username: req.session.username,
  });
});

exports.createForm = asyncHandler(async (req, res) => {
  const [seatPlans, hallTypes] = await Promise.all([
    loadSeatPlans(),
    Promise.resolve(getHallTypeOptions()),
  ]);

  return renderForm(
    res,
    "halls/form",
    buildFormState({
      hall: null,
      req,
      hallName: "",
      hallTypes,
      selectedHallType: "Standard",
      seatPlans,
      selectedSeatPlanId: "",
    }),
  );
});

exports.createHall = asyncHandler(async (req, res) => {
  const { errors, data, formData } = validateHallInput(req.body, {
    isValidObjectId,
  });

  const [seatPlans, hallTypes] = await Promise.all([
    loadSeatPlans(),
    Promise.resolve(getHallTypeOptions()),
  ]);

  if (errors.length > 0) {
    return renderForm(
      res,
      "halls/form",
      buildFormState({
        hall: null,
        req,
        errors,
        hallName: formData.hallName,
        hallTypes,
        selectedHallType: formData.selectedHallType,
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
        hallTypes,
        selectedHallType: formData.selectedHallType,
        seatPlans,
        selectedSeatPlanId: formData.selectedSeatPlanId,
      }),
      400,
    );
  }

  try {
    await Hall.create({
      name: data.name,
      hallType: data.hallType,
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
        hallTypes,
        selectedHallType: formData.selectedHallType,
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
  const [seatPlans, hallTypes] = await Promise.all([
    loadSeatPlans(hall.seatPlan),
    Promise.resolve(getHallTypeOptions()),
  ]);

  return renderForm(
    res,
    "halls/form",
    buildFormState({
      hall,
      req,
      hallName: hall.name,
      hallTypes,
      selectedHallType: hall.hallType || "Standard",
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
    hallType: data.hallType || hall.hallType || "Standard",
    seatPlan: data.seatPlanId || hall.seatPlan,
    underMaintenance: data.underMaintenance,
  };
  const [seatPlans, hallTypes] = await Promise.all([
    loadSeatPlans(hall.seatPlan),
    Promise.resolve(getHallTypeOptions()),
  ]);

  if (errors.length > 0) {
    return renderForm(
      res,
      "halls/form",
      buildFormState({
        hall: hallStub,
        req,
        errors,
        hallName: formData.hallName,
        hallTypes,
        selectedHallType: formData.selectedHallType,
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
        hallTypes,
        selectedHallType: formData.selectedHallType,
        seatPlans,
        selectedSeatPlanId: formData.selectedSeatPlanId,
      }),
      400,
    );
  }

  const isTurningMaintenanceOn =
    !hall.underMaintenance && data.underMaintenance === true;

  if (isTurningMaintenanceOn) {
    const hasFutureScreenings = await hasFutureScreeningsForHall(hall._id);
    if (hasFutureScreenings) {
      return renderForm(
        res,
        "halls/form",
        buildFormState({
          hall: hallStub,
          req,
          errors: [
            "Cannot set hall under maintenance while future screenings are scheduled.",
          ],
          hallName: formData.hallName,
          hallTypes,
          selectedHallType: formData.selectedHallType,
          seatPlans,
          selectedSeatPlanId: formData.selectedSeatPlanId,
        }),
        400,
      );
    }
  }

  let updatedHall;
  try {
    updatedHall = await Hall.findByIdAndUpdate(
      req.params.id,
      {
        name: data.name,
        hallType: data.hallType,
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
        hallTypes,
        selectedHallType: formData.selectedHallType,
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
