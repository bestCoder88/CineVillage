import { CINEMA_TIME_ZONE } from "./date.js";

const DEFAULT_EVENT_DURATION_MINS = 120;

function normalizeDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  return date;
}

function toCalendarUtc(value) {
  return value
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}/, "");
}

function getEndDate(startDate, endAt, durationMins = DEFAULT_EVENT_DURATION_MINS) {
  const explicitEndDate = normalizeDate(endAt);
  if (explicitEndDate) {
    return explicitEndDate;
  }

  return new Date(startDate.getTime() + Number(durationMins || 0) * 60 * 1000);
}

export function buildCalendarEvent({
  title,
  startAt,
  endAt,
  durationMins = DEFAULT_EVENT_DURATION_MINS,
  description = "",
  location = "",
}) {
  const startDate = normalizeDate(startAt);
  if (!startDate) {
    return null;
  }

  const endDate = getEndDate(startDate, endAt, durationMins);

  return {
    title: String(title || "CineVillage Movie"),
    description: String(description || ""),
    location: String(location || ""),
    startUtc: toCalendarUtc(startDate),
    endUtc: toCalendarUtc(endDate),
  };
}

export function buildGoogleCalendarUrl(event) {
  if (!event?.startUtc || !event?.endUtc) {
    return "";
  }

  const params = new URLSearchParams({
    action: "TEMPLATE",
    ctz: CINEMA_TIME_ZONE,
    text: event.title || "CineVillage Movie",
    dates: `${event.startUtc}/${event.endUtc}`,
    details: event.description || "",
    location: event.location || "",
  });

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}
