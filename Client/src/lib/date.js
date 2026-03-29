export function formatDateTime(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  return date.toLocaleString();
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
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}
