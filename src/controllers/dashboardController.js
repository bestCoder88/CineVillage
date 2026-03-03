const Movie = require("../models/Movie");
const Hall = require("../models/Hall");
const Screening = require("../models/Screening");
const { asyncHandler } = require("../utils/controllerHelpers");

// Operational window: 9:00 AM to 11:00 PM
const OPERATIONAL_START_HOUR = 9;
const OPERATIONAL_END_HOUR = 23;

/**
 * Format time as HH:MM
 */
function formatTime(date) {
  if (!date) return "—";
  return date.toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

/**
 * Calculate free windows for a hall given today's screenings
 * Starts from 'now' (or operational start if before it) to end of operational day
 */
function calculateFreeWindows(screenings, startOfDay, endOfDay, now) {
  const opStart = new Date(startOfDay);
  opStart.setHours(OPERATIONAL_START_HOUR, 0, 0, 0);
  const opEnd = new Date(startOfDay);
  opEnd.setHours(OPERATIONAL_END_HOUR, 0, 0, 0);

  // Start from now (or op start if before operational hours)
  const effectiveStart = now > opStart ? now : opStart;

  // If past operational hours, no windows available
  if (effectiveStart >= opEnd) {
    return [];
  }

  if (screenings.length === 0) {
    return [{ start: effectiveStart, end: opEnd }];
  }

  // Sort screenings by start time
  const sorted = [...screenings].sort((a, b) => a.startAt - b.startAt);

  const windows = [];
  let cursor = effectiveStart;

  for (const s of sorted) {
    const screeningStart = s.startAt < opStart ? opStart : s.startAt;
    const screeningEnd = s.endAt > opEnd ? opEnd : s.endAt;

    if (cursor < screeningStart) {
      windows.push({ start: new Date(cursor), end: new Date(screeningStart) });
    }
    if (screeningEnd > cursor) {
      cursor = new Date(screeningEnd);
    }
  }

  if (cursor < opEnd) {
    windows.push({ start: new Date(cursor), end: opEnd });
  }

  return windows;
}

/**
 * Find next available time slot for a hall
 */
function findNextAvailable(screenings, now, startOfDay) {
  const opStart = new Date(startOfDay);
  opStart.setHours(OPERATIONAL_START_HOUR, 0, 0, 0);
  const opEnd = new Date(startOfDay);
  opEnd.setHours(OPERATIONAL_END_HOUR, 0, 0, 0);

  // If currently before operational hours
  const effectiveNow = now < opStart ? opStart : now;

  // Filter screenings that end after now
  const relevant = screenings
    .filter((s) => s.endAt > effectiveNow)
    .sort((a, b) => a.startAt - b.startAt);

  if (relevant.length === 0) {
    return { available: true, time: null };
  }

  // Check if currently in a screening
  const current = relevant.find(
    (s) => s.startAt <= effectiveNow && s.endAt > effectiveNow,
  );
  if (current) {
    return { available: false, time: current.endAt };
  }

  // Free now
  return { available: true, time: null };
}

exports.showDashboard = asyncHandler(async (req, res) => {
  const now = new Date();
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);
  const endOfToday = new Date(now);
  endOfToday.setHours(23, 59, 59, 999);

  // ==========================================
  // Section 1: KPI Summary Row
  // ==========================================
  const [activeMoviesCount, hallsData, todayScreeningsCount] =
    await Promise.all([
      Movie.countDocuments({ status: { $ne: "Archived" } }),
      Hall.find().populate("seatPlan", "name").lean(),
      Screening.countDocuments({
        startAt: { $lte: endOfToday },
        endAt: { $gte: startOfToday },
      }),
    ]);

  const activeHalls = hallsData.filter((h) => !h.underMaintenance).length;
  const maintenanceHalls = hallsData.filter((h) => h.underMaintenance).length;

  const kpiSummary = {
    totalActiveMovies: activeMoviesCount,
    totalScreeningsToday: todayScreeningsCount,
    activeHalls,
    hallsUnderMaintenance: maintenanceHalls,
  };

  // ==========================================
  // Section 2 & 3: Today's Operations & Free Windows
  // ==========================================
  const todayScreenings = await Screening.find({
    startAt: { $lte: endOfToday },
    endAt: { $gte: startOfToday },
  })
    .populate("movie", "title")
    .populate("hall", "name")
    .lean();

  // Group screenings by hall
  const screeningsByHallId = {};
  for (const s of todayScreenings) {
    const hallId = String(s.hall._id);
    if (!screeningsByHallId[hallId]) {
      screeningsByHallId[hallId] = [];
    }
    screeningsByHallId[hallId].push(s);
  }

  const hallOperations = hallsData.map((hall) => {
    const hallId = String(hall._id);
    const hallScreenings = screeningsByHallId[hallId] || [];

    if (hall.underMaintenance) {
      return {
        id: hallId,
        name: hall.name,
        status: "maintenance",
        totalScreenings: 0,
        firstScreening: null,
        lastScreening: null,
        utilisation: 0,
        nextAvailable: "Not Schedulable",
        freeWindows: [],
        freeWindowsDisplay: "Under Maintenance",
      };
    }

    const sorted = [...hallScreenings].sort((a, b) => a.startAt - b.startAt);
    const firstScreening = sorted.length > 0 ? sorted[0].startAt : null;
    const lastScreening =
      sorted.length > 0 ? sorted[sorted.length - 1].endAt : null;

    const freeWindows = calculateFreeWindows(
      hallScreenings,
      startOfToday,
      endOfToday,
      now,
    );
    const nextAvailResult = findNextAvailable(
      hallScreenings,
      now,
      startOfToday,
    );

    let nextAvailableText;
    if (nextAvailResult.available) {
      nextAvailableText = "Available Now";
    } else {
      nextAvailableText = formatTime(nextAvailResult.time);
    }

    // Format free windows for display
    let freeWindowsDisplay;
    if (freeWindows.length === 0) {
      freeWindowsDisplay = "Fully Booked";
    } else {
      freeWindowsDisplay = freeWindows.map((w) => ({
        label: `${formatTime(w.start)}–${formatTime(w.end)}`,
      }));
    }

    return {
      id: hallId,
      name: hall.name,
      status: "active",
      totalScreenings: hallScreenings.length,
      firstScreening,
      lastScreening,
      nextAvailable: nextAvailableText,
      freeWindows,
      freeWindowsDisplay,
    };
  });

  // Sort by name
  hallOperations.sort((a, b) => a.name.localeCompare(b.name));

  // ==========================================
  // Section 4: Upcoming Screenings (Today)
  // ==========================================
  const upcomingScreenings = await Screening.find({
    endAt: { $gt: now },
    startAt: { $lte: endOfToday },
  })
    .populate("movie", "title durationMins")
    .populate("hall", "name")
    .sort({ startAt: 1 })
    .lean();

  const thirtyMinsFromNow = new Date(now.getTime() + 30 * 60000);

  const upcomingList = upcomingScreenings.map((s) => {
    const isOngoing = s.startAt <= now && s.endAt > now;
    const isStartingSoon = !isOngoing && s.startAt <= thirtyMinsFromNow;

    return {
      id: s._id,
      startTime: s.startAt,
      movieTitle: s.movie.title,
      hallName: s.hall.name,
      duration: s.movie.durationMins,
      status: isOngoing ? "Ongoing" : "Scheduled",
      highlight: isStartingSoon,
    };
  });

  // ==========================================
  // Section 5: System Alerts
  // ==========================================
  const alerts = [];

  // Check for halls under maintenance with upcoming screenings (URGENT)
  const futureScreenings = await Screening.find({
    endAt: { $gte: now },
  })
    .populate("hall", "name underMaintenance")
    .populate("movie", "title")
    .lean();

  const maintenanceHallsWithScreenings = new Map();
  for (const s of futureScreenings) {
    if (s.hall.underMaintenance) {
      maintenanceHallsWithScreenings.set(String(s.hall._id), s.hall.name);
    }
  }
  for (const [hallId, hallName] of maintenanceHallsWithScreenings) {
    alerts.push({
      text: `${hallName} is under maintenance but has upcoming screenings scheduled`,
      urgent: true,
      type: "maintenance-with-screenings",
      hallId,
      hallName,
    });
  }

  // Check for overlapping screenings (shouldn't happen, but check anyway)
  const allScreenings = await Screening.find({
    startAt: { $gte: startOfToday },
  })
    .populate("hall", "name")
    .lean();

  const screeningsByHall = {};
  for (const s of allScreenings) {
    const hallId = String(s.hall._id);
    if (!screeningsByHall[hallId]) {
      screeningsByHall[hallId] = [];
    }
    screeningsByHall[hallId].push(s);
  }

  for (const [hallId, hallScrns] of Object.entries(screeningsByHall)) {
    const sorted = hallScrns.sort((a, b) => a.startAt - b.startAt);
    for (let i = 0; i < sorted.length - 1; i++) {
      if (sorted[i].endAt > sorted[i + 1].startAt) {
        alerts.push({
          text: `Overlapping screenings detected in ${sorted[i].hall.name}`,
          urgent: true,
        });
        break;
      }
    }
  }

  // Halls with no screenings today
  for (const hall of hallsData) {
    if (hall.underMaintenance) continue;
    const hallId = String(hall._id);
    if (
      !screeningsByHallId[hallId] ||
      screeningsByHallId[hallId].length === 0
    ) {
      alerts.push({
        text: `${hall.name} has no screenings scheduled today`,
        urgent: false,
      });
    }
  }

  // Movies with no screenings assigned (active movies only)
  const activeMovies = await Movie.find({ status: { $ne: "Archived" } }).lean();
  const moviesWithScreenings = new Set(
    (await Screening.find().distinct("movie")).map(String),
  );
  for (const movie of activeMovies) {
    if (!moviesWithScreenings.has(String(movie._id))) {
      alerts.push({
        text: `"${movie.title}" has no screenings assigned`,
        urgent: false,
      });
    }
  }

  // Missing seat plan assigned to hall
  for (const hall of hallsData) {
    if (!hall.seatPlan) {
      alerts.push({
        text: `${hall.name} has no seat plan assigned`,
        urgent: false,
      });
    }
  }

  // Screenings ending past operational window (after 11 PM)
  const opEndToday = new Date(startOfToday);
  opEndToday.setHours(OPERATIONAL_END_HOUR, 0, 0, 0);
  for (const s of todayScreenings) {
    if (s.endAt > opEndToday) {
      alerts.push({
        text: `Screening of "${s.movie.title}" in ${s.hall.name} ends past operational hours`,
        urgent: false,
      });
    }
  }

  // Sort alerts: urgent first
  alerts.sort((a, b) => (b.urgent ? 1 : 0) - (a.urgent ? 1 : 0));

  res.render("dashboard/index", {
    username: req.session.username,
    kpiSummary,
    hallOperations,
    upcomingList,
    alerts,
    now,
    formatTime,
  });
});
