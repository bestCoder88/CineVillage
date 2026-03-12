const SeatPlan = require("../models/SeatPlan");
const Hall = require("../models/Hall");
const { SEAT_TYPES } = require("../config/constants");

/**
 * Get all seat plan names for dropdowns/filters.
 * @returns {Promise<string[]>} Array of seat plan names
 */
async function getAllSeatPlanNames() {
  const seatPlans = await SeatPlan.find()
    .select("name")
    .sort({ name: 1 })
    .lean();
  return seatPlans.map((p) => p.name);
}

/**
 * Get seat plans with usage metadata (which halls use them).
 * @param {Object} query - MongoDB query object for filtering seat plans
 * @returns {Promise<Array>} Seat plans with usage metadata
 */
async function getSeatPlansWithUsageMetadata(query = {}) {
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

  return seatPlans.map((plan) => {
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
}

/**
 * Calculate summary statistics for seat plans.
 * @param {Array} plansWithMetadata - Seat plans with usage metadata
 * @returns {Object} Summary with inUse, unused, and totalSeats counts
 */
function calculateSeatPlanSummary(plansWithMetadata) {
  const inUsePlans = plansWithMetadata.filter((p) => p.isInUse).length;
  const unusedPlans = plansWithMetadata.filter((p) => !p.isInUse).length;
  const totalSeatsAcross = plansWithMetadata.reduce(
    (sum, plan) => sum + (plan.totalSeats || 0),
    0,
  );

  return {
    inUse: inUsePlans,
    unused: unusedPlans,
    totalSeats: totalSeatsAcross,
  };
}

/**
 * Calculate the number of accessible (wheelchair) seats in a seat plan.
 * @param {Object} seatPlan - Seat plan with seatRows
 * @returns {number} Count of wheelchair accessible seats
 */
function calculateAccessibleSeats(seatPlan) {
  if (!seatPlan || !Array.isArray(seatPlan.seatRows)) {
    return 0;
  }

  return seatPlan.seatRows.reduce((sum, row) => {
    if (!Array.isArray(row.seats)) {
      return sum;
    }
    return (
      sum +
      row.seats.filter((seat) => seat.type === SEAT_TYPES.WHEELCHAIR).length
    );
  }, 0);
}

/**
 * Get halls that are assigned to a specific seat plan.
 * @param {string} seatPlanId - The seat plan ObjectId
 * @returns {Promise<Array>} Assigned halls
 */
async function getAssignedHalls(seatPlanId) {
  return Hall.find({ seatPlan: seatPlanId })
    .select("name underMaintenance")
    .sort({ name: 1 });
}

/**
 * Delete a seat plan with business rule validation.
 * Prevents deletion if the seat plan is assigned to any halls.
 * @param {string} seatPlanId - The seat plan ObjectId
 * @returns {Promise<{deleted: boolean, reason: string|null, plan: Object|null}>}
 */
async function deleteSeatPlanWithRules(seatPlanId) {
  const inUse = await Hall.exists({ seatPlan: seatPlanId });
  if (inUse) {
    return { deleted: false, reason: "in-use", plan: null };
  }

  const plan = await SeatPlan.findByIdAndDelete(seatPlanId);
  return { deleted: Boolean(plan), reason: null, plan };
}

module.exports = {
  getAllSeatPlanNames,
  getSeatPlansWithUsageMetadata,
  calculateSeatPlanSummary,
  calculateAccessibleSeats,
  getAssignedHalls,
  deleteSeatPlanWithRules,
};
