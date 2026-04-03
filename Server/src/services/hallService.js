const Hall = require("../models/Hall");
const SeatPlan = require("../models/SeatPlan");
const Screening = require("../models/Screening");
const { SEAT_TYPES } = require("../config/constants");

const HALL_TYPES = ["Standard", "IMAX", "Premium"];

/**
 * Get all hall names for dropdowns/filters.
 * @returns {Promise<string[]>} Array of hall names
 */
async function getAllHallNames() {
  const halls = await Hall.find().select("name").sort({ name: 1 }).lean();
  return halls.map((h) => h.name);
}

/**
 * Get halls with today's screening counts.
 * @param {Object} query - MongoDB query object for filtering halls
 * @returns {Promise<Array>} Halls with metadata
 */
async function getHallsWithTodayScreenings(query = {}) {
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

  return halls.map((hall) => ({
    ...(hall.toObject ? hall.toObject() : hall),
    todayScreeningsCount: todayScreeningsByHallId[String(hall._id)] || 0,
  }));
}

/**
 * Calculate summary statistics for halls.
 * @param {Array} halls - Array of hall documents with populated seatPlan
 * @returns {Object} Summary with active, underMaintenance, and totalSeats counts
 */
function calculateHallSummary(halls) {
  const activeHalls = halls.filter((h) => !h.underMaintenance).length;
  const maintenanceHalls = halls.filter((h) => h.underMaintenance).length;
  const totalSeatsAcross = halls.reduce(
    (sum, hall) => sum + (hall.seatPlan?.totalSeats || 0),
    0,
  );

  return {
    active: activeHalls,
    underMaintenance: maintenanceHalls,
    totalSeats: totalSeatsAcross,
  };
}

/**
 * Calculate the number of wheelchair accessible seats in a hall's seat plan.
 * @param {Object} hall - Hall document with populated seatPlan
 * @returns {number} Count of wheelchair accessible seats
 */
function calculateWheelchairSeats(hall) {
  if (!hall || !hall.seatPlan || !hall.seatPlan.seatRows) {
    return 0;
  }

  return hall.seatPlan.seatRows.reduce((sum, row) => {
    if (!Array.isArray(row.seats)) {
      return sum;
    }
    return (
      sum +
      row.seats.filter((seat) => seat.type === SEAT_TYPES.WHEELCHAIR).length
    );
  }, 0);
}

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

async function hasFutureScreeningsForHall(hallId, now = new Date()) {
  const futureScreening = await Screening.findOne({
    hall: hallId,
    startAt: { $gt: now },
  })
    .select("_id")
    .lean();

  return Boolean(futureScreening);
}

function getHallTypeOptions() {
  return HALL_TYPES;
}

module.exports = {
  getHallTypeOptions,
  getAllHallNames,
  getHallsWithTodayScreenings,
  calculateHallSummary,
  calculateWheelchairSeats,
  loadSeatPlans,
  resolveAssignableSeatPlan,
  hasFutureScreeningsForHall,
  deleteHallWithRules,
};
