const crypto = require("crypto");
const Screening = require("../models/Screening");

const RESERVATION_TTL_MS = 60 * 1000;
const CLEANUP_INTERVAL_MS = 30 * 1000;

// Normalizes a single seat label to a canonical uppercase value.
function normalizeSeatNumber(value) {
  return String(value || "").trim().toUpperCase();
}

// Normalizes, deduplicates, and removes empty seat labels from a list.
function normalizeSeatNumbers(values) {
  if (!Array.isArray(values)) {
    return [];
  }

  return [...new Set(values.map(normalizeSeatNumber).filter(Boolean))];
}

// Generates a unique token used to identify a temporary reservation hold.
function generateReservationToken() {
  if (typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }

  return crypto.randomBytes(16).toString("hex");
}

// Returns all seat numbers that are currently held by unexpired reservations.
function getActivePendingSeatNumbers(screening, now = new Date()) {
  const rows = Array.isArray(screening?.pendingSeatReservations)
    ? screening.pendingSeatReservations
    : [];

  return rows
    .filter((reservation) => {
      const expiresAt = new Date(reservation?.expiresAt || 0);
      return Number.isFinite(expiresAt.getTime()) && expiresAt > now;
    })
    .flatMap((reservation) => normalizeSeatNumbers(reservation?.seatNumbers || []));
}

// Removes expired pending reservations from all screenings.
async function cleanupExpiredSeatReservations(now = new Date()) {
  const result = await Screening.updateMany(
    { "pendingSeatReservations.expiresAt": { $lte: now } },
    {
      $pull: {
        pendingSeatReservations: {
          expiresAt: { $lte: now },
        },
      },
    },
  );

  return Number(result?.modifiedCount || 0);
}

// Atomically claims a set of seats as a temporary reservation hold.
async function claimSeatsAtomically({
  screeningId,
  seatNumbers,
  customerId = null,
  ttlMs = RESERVATION_TTL_MS,
}) {
  const normalizedSeats = normalizeSeatNumbers(seatNumbers);
  if (normalizedSeats.length === 0) {
    return {
      claimed: false,
      token: null,
      expiresAt: null,
      seatNumbers: [],
    };
  }

  const now = new Date();
  const expiresAt = new Date(now.getTime() + Math.max(5_000, Number(ttlMs || 0)));
  const token = generateReservationToken();

  await Screening.updateOne(
    { _id: screeningId },
    {
      $pull: {
        pendingSeatReservations: {
          expiresAt: { $lte: now },
        },
      },
    },
  );

  const claimed = await Screening.findOneAndUpdate(
    {
      _id: screeningId,
      soldSeats: { $nin: normalizedSeats },
      pendingSeatReservations: {
        $not: {
          $elemMatch: {
            expiresAt: { $gt: now },
            seatNumbers: { $in: normalizedSeats },
          },
        },
      },
    },
    {
      $push: {
        pendingSeatReservations: {
          token,
          customer: customerId || null,
          seatNumbers: normalizedSeats,
          expiresAt,
          createdAt: now,
        },
      },
    },
    { new: false },
  ).lean();

  return {
    claimed: Boolean(claimed),
    token: claimed ? token : null,
    expiresAt: claimed ? expiresAt : null,
    seatNumbers: normalizedSeats,
  };
}

// Releases a specific temporary reservation token from a screening.
async function releaseSeatReservation({ screeningId, token }) {
  if (!token) {
    return;
  }

  await Screening.updateOne(
    { _id: screeningId },
    {
      $pull: {
        pendingSeatReservations: {
          token: String(token),
        },
      },
    },
  );
}

// Converts a temporary reservation into sold seats and clears the hold token.
async function finalizeSeatReservation({
  screeningId,
  token,
  seatNumbers,
}) {
  const normalizedSeats = normalizeSeatNumbers(seatNumbers);
  if (normalizedSeats.length === 0) {
    return;
  }

  await Screening.updateOne(
    { _id: screeningId },
    {
      $addToSet: {
        soldSeats: { $each: normalizedSeats },
      },
      $pull: {
        pendingSeatReservations: {
          token: String(token || ""),
        },
      },
    },
  );
}

// Starts a background timer that periodically clears expired reservations.
function startExpiredSeatReservationCleanupJob({
  intervalMs = CLEANUP_INTERVAL_MS,
} = {}) {
  const timer = setInterval(async () => {
    try {
      await cleanupExpiredSeatReservations();
    } catch (error) {
      console.error("Seat reservation cleanup failed:", error);
    }
  }, Math.max(5_000, Number(intervalMs || 0)));

  if (typeof timer.unref === "function") {
    timer.unref();
  }

  return () => clearInterval(timer);
}

module.exports = {
  RESERVATION_TTL_MS,
  CLEANUP_INTERVAL_MS,
  normalizeSeatNumbers,
  getActivePendingSeatNumbers,
  cleanupExpiredSeatReservations,
  claimSeatsAtomically,
  releaseSeatReservation,
  finalizeSeatReservation,
  startExpiredSeatReservationCleanupJob,
};
