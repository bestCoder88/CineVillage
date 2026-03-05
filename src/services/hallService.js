const Hall = require("../models/Hall");
const SeatPlan = require("../models/SeatPlan");
const Screening = require("../models/Screening");

async function loadSeatPlans(selectedSeatPlanId = null) {
  const query = selectedSeatPlanId
    ? { $or: [{ isAvailable: true }, { _id: selectedSeatPlanId }] }
    : { isAvailable: true };

  return SeatPlan.find(query).sort({ name: 1 });
}

async function resolveAssignableSeatPlan(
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

async function deleteHallWithRules(hallId) {
  const inUse = await Screening.exists({ hall: hallId });
  if (inUse) {
    return { deleted: false, reason: "in-use", hall: null };
  }

  const hall = await Hall.findByIdAndDelete(hallId);
  return { deleted: Boolean(hall), reason: null, hall };
}

module.exports = {
  loadSeatPlans,
  resolveAssignableSeatPlan,
  deleteHallWithRules,
};
