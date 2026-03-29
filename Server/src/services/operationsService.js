const Operation = require("../models/Operation");
const Screening = require("../models/Screening");
const { DEFAULT_HOURS } = require("../config/constants");

const DAY_LABELS = [
  { dayOfWeek: 1, label: "Monday" },
  { dayOfWeek: 2, label: "Tuesday" },
  { dayOfWeek: 3, label: "Wednesday" },
  { dayOfWeek: 4, label: "Thursday" },
  { dayOfWeek: 5, label: "Friday" },
  { dayOfWeek: 6, label: "Saturday" },
  { dayOfWeek: 0, label: "Sunday" },
];

const DEFAULT_WEEKLY_HOURS = [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
  dayOfWeek,
  isClosed: false,
  openTime: DEFAULT_HOURS.OPEN_TIME,
  closeTime: DEFAULT_HOURS.CLOSE_TIME,
}));

function buildDefaultOperationConfig() {
  return {
    key: "default",
    weeklyHours: DEFAULT_WEEKLY_HOURS.map((day) => ({ ...day })),
  };
}

function parseTimeToMinutes(value) {
  if (typeof value !== "string") {
    return null;
  }

  const match = value.match(/^([01]\d|2[0-3]):([0-5]\d)$/);
  if (!match) {
    return null;
  }

  return Number(match[1]) * 60 + Number(match[2]);
}

function mapWeeklyHoursForView(weeklyHours) {
  const byDay = new Map((weeklyHours || []).map((d) => [d.dayOfWeek, d]));
  return DAY_LABELS.map(({ dayOfWeek, label }) => {
    const config = byDay.get(dayOfWeek) || {
      dayOfWeek,
      isClosed: false,
      openTime: DEFAULT_HOURS.OPEN_TIME,
      closeTime: DEFAULT_HOURS.CLOSE_TIME,
    };

    return {
      dayOfWeek,
      label,
      isClosed: Boolean(config.isClosed),
      openTime: config.openTime,
      closeTime: config.closeTime,
    };
  });
}

function parseWeeklyHoursInput(body = {}) {
  const errors = [];
  const weeklyHours = [];

  DAY_LABELS.forEach(({ dayOfWeek, label }) => {
    const isClosed = body[`isClosed_${dayOfWeek}`] === "on";
    const openTime =
      typeof body[`openTime_${dayOfWeek}`] === "string"
        ? body[`openTime_${dayOfWeek}`].trim()
        : "";
    const closeTime =
      typeof body[`closeTime_${dayOfWeek}`] === "string"
        ? body[`closeTime_${dayOfWeek}`].trim()
        : "";

    if (!isClosed) {
      const openMins = parseTimeToMinutes(openTime);
      const closeMins = parseTimeToMinutes(closeTime);

      if (openMins === null || closeMins === null) {
        errors.push(`${label}: opening and closing time are required.`);
      } else if (openMins >= closeMins) {
        errors.push(`${label}: closing time must be after opening time.`);
      }
    }

    weeklyHours.push({
      dayOfWeek,
      isClosed,
      openTime: openTime || DEFAULT_HOURS.OPEN_TIME,
      closeTime: closeTime || DEFAULT_HOURS.CLOSE_TIME,
    });
  });

  return { errors, weeklyHours };
}

function normalizeWeeklyHours(weeklyHours) {
  const byDay = new Map();

  if (Array.isArray(weeklyHours)) {
    weeklyHours.forEach((entry) => {
      if (!entry || typeof entry.dayOfWeek !== "number") {
        return;
      }

      byDay.set(entry.dayOfWeek, {
        dayOfWeek: entry.dayOfWeek,
        isClosed: Boolean(entry.isClosed),
        openTime: entry.openTime || DEFAULT_HOURS.OPEN_TIME,
        closeTime: entry.closeTime || DEFAULT_HOURS.CLOSE_TIME,
      });
    });
  }

  return [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => {
    return (
      byDay.get(dayOfWeek) || {
        dayOfWeek,
        isClosed: false,
        openTime: DEFAULT_HOURS.OPEN_TIME,
        closeTime: DEFAULT_HOURS.CLOSE_TIME,
      }
    );
  });
}

async function getOperationConfig() {
  let config = await Operation.findOne({ key: "default" }).lean();

  if (!config) {
    config = await Operation.create(buildDefaultOperationConfig());
    return {
      ...(config.toObject ? config.toObject() : config),
      weeklyHours: normalizeWeeklyHours(config.weeklyHours),
    };
  }

  return {
    ...config,
    weeklyHours: normalizeWeeklyHours(config.weeklyHours),
  };
}

async function saveOperationWeeklyHours(weeklyHours) {
  const normalized = normalizeWeeklyHours(weeklyHours);

  await Operation.findOneAndUpdate(
    { key: "default" },
    {
      key: "default",
      weeklyHours: normalized,
    },
    {
      upsert: true,
      new: true,
      runValidators: true,
      setDefaultsOnInsert: true,
    },
  );
}

function getHoursForDate(weeklyHours, date) {
  const dayOfWeek = date.getDay();
  const dayConfig = (weeklyHours || []).find((d) => d.dayOfWeek === dayOfWeek);
  if (!dayConfig) {
    return {
      dayOfWeek,
      isClosed: false,
      openTime: DEFAULT_HOURS.OPEN_TIME,
      closeTime: DEFAULT_HOURS.CLOSE_TIME,
    };
  }
  return dayConfig;
}

function validateScreeningWithinOperatingHours({
  startDate,
  endDate,
  weeklyHours,
}) {
  const sameDay =
    startDate.getFullYear() === endDate.getFullYear() &&
    startDate.getMonth() === endDate.getMonth() &&
    startDate.getDate() === endDate.getDate();

  if (!sameDay) {
    return {
      isValid: false,
      message:
        "Screening must start and end on the same day within operating hours.",
    };
  }

  const dayHours = getHoursForDate(weeklyHours, startDate);

  if (dayHours.isClosed) {
    return {
      isValid: false,
      message: "Selected day is marked as closed in Operations hours.",
    };
  }

  const openMins = parseTimeToMinutes(dayHours.openTime);
  const closeMins = parseTimeToMinutes(dayHours.closeTime);

  if (openMins === null || closeMins === null || openMins >= closeMins) {
    return {
      isValid: false,
      message:
        "Operations hours are invalid for the selected day. Please update the Operations page.",
    };
  }

  const startMins = startDate.getHours() * 60 + startDate.getMinutes();
  const endMins = endDate.getHours() * 60 + endDate.getMinutes();

  if (startMins < openMins || endMins > closeMins) {
    return {
      isValid: false,
      message: `Screening must be within operating hours (${dayHours.openTime}–${dayHours.closeTime}).`,
    };
  }

  return { isValid: true };
}

// Validate that new operating hours don't conflict with ongoing/future screenings
async function validateOperatingHoursChange(newWeeklyHours) {
  const now = new Date();

  // Find all ongoing and future screenings
  const screenings = await Screening.find({ endAt: { $gte: now } })
    .populate("movie", "title")
    .populate("hall", "name")
    .sort({ startAt: 1 });

  if (screenings.length === 0) {
    return { isValid: true, conflictingScreenings: [] };
  }

  const conflictingScreenings = [];

  for (const screening of screenings) {
    const validation = validateScreeningWithinOperatingHours({
      startDate: new Date(screening.startAt),
      endDate: new Date(screening.endAt),
      weeklyHours: newWeeklyHours,
    });

    if (!validation.isValid) {
      const isOngoing =
        new Date(screening.startAt) <= now && new Date(screening.endAt) >= now;

      conflictingScreenings.push({
        id: screening._id,
        movieTitle: screening.movie?.title || "Unknown Movie",
        hallName: screening.hall?.name || "Unknown Hall",
        startAt: screening.startAt,
        endAt: screening.endAt,
        isOngoing,
        reason: validation.message,
      });
    }
  }

  return {
    isValid: conflictingScreenings.length === 0,
    conflictingScreenings,
  };
}

module.exports = {
  getOperationConfig,
  saveOperationWeeklyHours,
  parseTimeToMinutes,
  parseWeeklyHoursInput,
  mapWeeklyHoursForView,
  validateScreeningWithinOperatingHours,
  validateOperatingHoursChange,
};
