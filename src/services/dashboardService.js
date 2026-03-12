const Movie = require("../models/Movie");
const Hall = require("../models/Hall");
const Screening = require("../models/Screening");
const { TIME, DEFAULT_HOURS, MOVIE_STATUS } = require("../config/constants");
const {
  getOperationConfig,
  parseTimeToMinutes,
} = require("./operationsService");

function formatTime(date) {
  if (!date) return "—";
  return date.toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getTodayOperatingWindow(startOfDay, weeklyHours) {
  const dayOfWeek = startOfDay.getDay();
  const todayConfig = (weeklyHours || []).find(
    (d) => d.dayOfWeek === dayOfWeek,
  );

  if (!todayConfig) {
    const fallbackStart = new Date(startOfDay);
    fallbackStart.setHours(9, 0, 0, 0);
    const fallbackEnd = new Date(startOfDay);
    fallbackEnd.setHours(23, 0, 0, 0);

    return {
      isClosed: false,
      isValid: true,
      openTime: DEFAULT_HOURS.OPEN_TIME,
      closeTime: DEFAULT_HOURS.CLOSE_TIME,
      opStart: fallbackStart,
      opEnd: fallbackEnd,
    };
  }

  if (todayConfig.isClosed) {
    return {
      isClosed: true,
      isValid: true,
      openTime: todayConfig.openTime,
      closeTime: todayConfig.closeTime,
      opStart: null,
      opEnd: null,
    };
  }

  const openMins = parseTimeToMinutes(todayConfig.openTime);
  const closeMins = parseTimeToMinutes(todayConfig.closeTime);

  if (openMins === null || closeMins === null || openMins >= closeMins) {
    return {
      isClosed: false,
      isValid: false,
      openTime: todayConfig.openTime,
      closeTime: todayConfig.closeTime,
      opStart: null,
      opEnd: null,
    };
  }

  const opStart = new Date(startOfDay);
  opStart.setHours(Math.floor(openMins / 60), openMins % 60, 0, 0);
  const opEnd = new Date(startOfDay);
  opEnd.setHours(Math.floor(closeMins / 60), closeMins % 60, 0, 0);

  return {
    isClosed: false,
    isValid: true,
    openTime: todayConfig.openTime,
    closeTime: todayConfig.closeTime,
    opStart,
    opEnd,
  };
}

// Returns list of free time windows for scheduling new screenings, based on existing screenings and today's operating hours.
function calculateFreeWindows(screenings, now, operatingWindow) { 
  if (
    !operatingWindow ||
    operatingWindow.isClosed ||
    !operatingWindow.isValid ||
    !operatingWindow.opStart ||
    !operatingWindow.opEnd
  ) {
    return [];
  }

  const { opStart, opEnd } = operatingWindow;
  const effectiveStart = now > opStart ? now : opStart;

  if (effectiveStart >= opEnd) {
    return [];
  }

  if (screenings.length === 0) {
    return [{ start: effectiveStart, end: opEnd }];
  }

  const sorted = [...screenings].sort((a, b) => a.startAt - b.startAt);
  const windows = [];
  let cursor = effectiveStart;

  for (const screening of sorted) {
    const screeningStart =
      screening.startAt < opStart ? opStart : screening.startAt;
    const screeningEnd = screening.endAt > opEnd ? opEnd : screening.endAt;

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


function findNextAvailable(screenings, now, operatingWindow) { 
  if (
    !operatingWindow ||
    operatingWindow.isClosed ||
    !operatingWindow.isValid ||
    !operatingWindow.opStart ||
    !operatingWindow.opEnd
  ) {
    return { available: false, time: null };
  }

  const { opStart, opEnd } = operatingWindow;

  if (now < opStart) {
    return { available: false, time: opStart };
  }

  if (now >= opEnd) {
    return { available: false, time: null };
  }

  const relevant = screenings
    .filter((screening) => screening.endAt > now)
    .sort((a, b) => a.startAt - b.startAt);

  if (relevant.length === 0) {
    return { available: true, time: null };
  }

  const current = relevant.find(
    (screening) => screening.startAt <= now && screening.endAt > now,
  );
  if (current) {
    return { available: false, time: current.endAt };
  }

  return { available: true, time: null };
}

function groupTodayScreeningsByHall(todayScreenings) {
  const screeningsByHallId = {};
  for (const screening of todayScreenings) {
    const hallId = String(screening.hall._id);
    if (!screeningsByHallId[hallId]) {
      screeningsByHallId[hallId] = [];
    }
    screeningsByHallId[hallId].push(screening);
  }

  return screeningsByHallId;
}

function buildHallOperations({
  hallsData,
  screeningsByHallId,
  now,
  todayOperatingWindow,
}) {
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
      now,
      todayOperatingWindow,
    );
    const nextAvailResult = findNextAvailable(
      hallScreenings,
      now,
      todayOperatingWindow,
    );

    let nextAvailableText;
    if (todayOperatingWindow.isClosed) {
      nextAvailableText = "Closed Today";
    } else if (!todayOperatingWindow.isValid) {
      nextAvailableText = "Set Operations Hours";
    } else if (nextAvailResult.available) {
      nextAvailableText = "Available Now";
    } else if (nextAvailResult.time) {
      nextAvailableText = formatTime(nextAvailResult.time);
    } else {
      nextAvailableText = "Unavailable";
    }

    let freeWindowsDisplay;
    if (todayOperatingWindow.isClosed) {
      freeWindowsDisplay = "Closed Today";
    } else if (!todayOperatingWindow.isValid) {
      freeWindowsDisplay = "Operations Hours Not Set";
    } else if (freeWindows.length === 0) {
      freeWindowsDisplay = "Fully Booked";
    } else {
      freeWindowsDisplay = freeWindows.map((window) => ({
        label: `${formatTime(window.start)}–${formatTime(window.end)}`,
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

  hallOperations.sort((a, b) => a.name.localeCompare(b.name));
  return hallOperations;
}

function buildUpcomingList({ upcomingScreenings, now }) {
  const thirtyMinsFromNow = new Date(now.getTime() + TIME.THIRTY_MINUTES_MS);

  return upcomingScreenings.map((screening) => {
    const isOngoing = screening.startAt <= now && screening.endAt > now;
    const isStartingSoon = !isOngoing && screening.startAt <= thirtyMinsFromNow;

    return {
      id: screening._id,
      startTime: screening.startAt,
      movieTitle: screening.movie.title,
      hallName: screening.hall.name,
      duration: screening.movie.durationMins,
      status: isOngoing ? "Ongoing" : "Scheduled",
      highlight: isStartingSoon,
    };
  });
}

function buildAlerts({
  hallsData,
  todayScreenings,
  screeningsByHallId,
  todayOperatingWindow,
  futureScreenings,
  allScreeningsFromToday,
  activeMovies,
  moviesWithScreenings,
}) {
  const alerts = [];

  const maintenanceHallsWithScreenings = new Map();
  for (const screening of futureScreenings) {
    if (screening.hall.underMaintenance) {
      maintenanceHallsWithScreenings.set(
        String(screening.hall._id),
        screening.hall.name,
      );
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

  const screeningsByHall = {};
  for (const screening of allScreeningsFromToday) {
    const hallId = String(screening.hall._id);
    if (!screeningsByHall[hallId]) {
      screeningsByHall[hallId] = [];
    }
    screeningsByHall[hallId].push(screening);
  }

  for (const hallScreenings of Object.values(screeningsByHall)) {
    const sorted = hallScreenings.sort((a, b) => a.startAt - b.startAt);
    for (let i = 0; i < sorted.length - 1; i += 1) {
      if (sorted[i].endAt > sorted[i + 1].startAt) {
        alerts.push({
          text: `Overlapping screenings detected in ${sorted[i].hall.name}`,
          urgent: true,
        });
        break;
      }
    }
  }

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

  for (const movie of activeMovies) {
    if (!moviesWithScreenings.has(String(movie._id))) {
      alerts.push({
        text: `"${movie.title}" has no screenings assigned`,
        urgent: false,
      });
    }
  }

  for (const hall of hallsData) {
    if (!hall.seatPlan) {
      alerts.push({
        text: `${hall.name} has no seat plan assigned`,
        urgent: false,
      });
    }
  }

  if (!todayOperatingWindow.isValid && !todayOperatingWindow.isClosed) {
    alerts.push({
      text: "Today's Operations hours are invalid. Update /operations settings.",
      urgent: true,
    });
  }

  for (const screening of todayScreenings) {
    const isOutsideClosedDay = todayOperatingWindow.isClosed;
    const isOutsideOpenHours =
      todayOperatingWindow.isValid &&
      !todayOperatingWindow.isClosed &&
      todayOperatingWindow.opStart &&
      todayOperatingWindow.opEnd &&
      (screening.startAt < todayOperatingWindow.opStart ||
        screening.endAt > todayOperatingWindow.opEnd);

    if (isOutsideClosedDay || isOutsideOpenHours) {
      alerts.push({
        text: `Screening of "${screening.movie.title}" in ${screening.hall.name} is outside today's operating hours`,
        urgent: true,
        type: "outside-operating-hours",
        screeningId: screening._id,
        hallId: screening.hall._id,
      });
    }
  }

  alerts.sort((a, b) => (b.urgent ? 1 : 0) - (a.urgent ? 1 : 0));
  return alerts;
}

async function buildDashboardData(now = new Date()) {
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);
  const endOfToday = new Date(now);
  endOfToday.setHours(23, 59, 59, 999);

  const [activeMoviesCount, hallsData, todayScreeningsCount, operationConfig] =
    await Promise.all([
      Movie.countDocuments({ status: { $ne: MOVIE_STATUS.ARCHIVED } }),
      Hall.find().populate("seatPlan", "name").lean(),
      Screening.countDocuments({
        startAt: { $lte: endOfToday },
        endAt: { $gte: startOfToday },
      }),
      getOperationConfig(),
    ]);

  const todayOperatingWindow = getTodayOperatingWindow(
    startOfToday,
    operationConfig.weeklyHours,
  );

  const activeHalls = hallsData.filter((hall) => !hall.underMaintenance).length;
  const maintenanceHalls = hallsData.filter(
    (hall) => hall.underMaintenance,
  ).length;

  const kpiSummary = {
    totalActiveMovies: activeMoviesCount,
    totalScreeningsToday: todayScreeningsCount,
    activeHalls,
    hallsUnderMaintenance: maintenanceHalls,
  };

  const todayScreenings = await Screening.find({
    startAt: { $lte: endOfToday },
    endAt: { $gte: startOfToday },
  })
    .populate("movie", "title")
    .populate("hall", "name")
    .lean();

  const screeningsByHallId = groupTodayScreeningsByHall(todayScreenings);
  const hallOperations = buildHallOperations({
    hallsData,
    screeningsByHallId,
    now,
    todayOperatingWindow,
  });

  const upcomingScreenings = await Screening.find({
    endAt: { $gt: now },
    startAt: { $lte: endOfToday },
  })
    .populate("movie", "title durationMins")
    .populate("hall", "name")
    .sort({ startAt: 1 })
    .lean();
  const upcomingList = buildUpcomingList({ upcomingScreenings, now });

  const [
    futureScreenings,
    allScreeningsFromToday,
    activeMovies,
    distinctMoviesWithScreenings,
  ] = await Promise.all([
    Screening.find({ endAt: { $gte: now } })
      .populate("hall", "name underMaintenance")
      .populate("movie", "title")
      .lean(),
    Screening.find({ startAt: { $gte: startOfToday } })
      .populate("hall", "name")
      .lean(),
    Movie.find({ status: { $ne: MOVIE_STATUS.ARCHIVED } }).lean(),
    Screening.find().distinct("movie"),
  ]);

  const moviesWithScreenings = new Set(
    distinctMoviesWithScreenings.map(String),
  );
  const alerts = buildAlerts({
    hallsData,
    todayScreenings,
    screeningsByHallId,
    todayOperatingWindow,
    futureScreenings,
    allScreeningsFromToday,
    activeMovies,
    moviesWithScreenings,
  });

  return {
    kpiSummary,
    hallOperations,
    upcomingList,
    alerts,
    now,
    formatTime,
  };
}

module.exports = {
  buildDashboardData,
  formatTime,
};
