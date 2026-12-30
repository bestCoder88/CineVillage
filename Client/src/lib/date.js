export const CINEMA_TIME_ZONE = "Asia/Singapore";

const dateKey = new Intl.DateTimeFormat("sv-SE", {
  timeZone: CINEMA_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const showtime = new Intl.DateTimeFormat("en-GB", {
  timeZone: CINEMA_TIME_ZONE,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
const dayLabel = new Intl.DateTimeFormat("en-GB", {
  timeZone: CINEMA_TIME_ZONE,
  weekday: "short",
  day: "numeric",
  month: "short",
});

export function cinemaDateKey(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : dateKey.format(date);
}

export function formatShowtime(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : showtime.format(date);
}

export function formatShowDay(value) {
  return dayLabel.format(new Date(value));
}

export function formatDateTime(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  const day = date.toLocaleDateString("en-GB", {
    timeZone: CINEMA_TIME_ZONE,
    dateStyle: "medium",
  });
  return `${day}, ${formatShowtime(date)} SGT`;
}

export function formatMovieRuntime(durationMins) {
  const totalMins = Number(durationMins);
  if (!Number.isFinite(totalMins) || totalMins <= 0) {
    return "-";
  }

  const hours = Math.floor(totalMins / 60);
  const mins = totalMins % 60;

  if (hours <= 0) {
    return `${mins}m`;
  }

  if (mins === 0) {
    return `${hours}h`;
  }

  return `${hours}h ${mins}m`;
}

export function formatReleaseDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "TBC";
  }

  return date.toLocaleDateString("en-GB", {
    timeZone: CINEMA_TIME_ZONE,
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}
