(function () {
  const root = document.getElementById("screening-seat-map");
  if (!root) return;

  const endpoint = root.getAttribute("data-seat-status-endpoint");
  if (!endpoint) return;

  const soldCountEl = document.getElementById("sold-seat-count");
  const availableCountEl = document.getElementById("available-seat-count");
  const totalCountEl = document.getElementById("total-seat-count");
  const lastUpdatedEl = document.getElementById("seat-map-last-updated");

  function formatRefreshTime(isoString) {
    if (!isoString) return "";
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return "";
    return date.toLocaleString("en-GB", {
      timeZone: "Asia/Singapore",
      dateStyle: "medium",
      timeStyle: "medium",
    });
  }

  function applySeatStatuses(seats) {
    if (!Array.isArray(seats)) return;

    seats.forEach((seat) => {
      const seatNumber = String(seat.seatNumber || "");
      if (!seatNumber) return;

      const seatNode = root.querySelector(`[data-seat-number="${seatNumber}"]`);
      if (!seatNode) return;

      seatNode.classList.remove("seat-tile-sold", "seat-tile-available");
      if (seat.status === "sold") {
        seatNode.classList.add("seat-tile-sold");
      } else {
        seatNode.classList.add("seat-tile-available");
      }

      seatNode.setAttribute("data-seat-status", seat.status || "available");
    });
  }

  function applyCounts(soldCount, availableCount) {
    const sold = Number.isFinite(Number(soldCount)) ? Number(soldCount) : 0;
    const available = Number.isFinite(Number(availableCount))
      ? Number(availableCount)
      : 0;

    if (soldCountEl) soldCountEl.textContent = String(sold);
    if (availableCountEl) availableCountEl.textContent = String(available);
    if (totalCountEl) totalCountEl.textContent = String(sold + available);
  }

  async function refreshSeatStatuses() {
    try {
      const response = await fetch(endpoint, {
        method: "GET",
        headers: {
          Accept: "application/json",
        },
        credentials: "same-origin",
      });

      if (!response.ok) return;

      const payload = await response.json();
      const data = payload && payload.data ? payload.data : {};

      applySeatStatuses(data.seats);
      applyCounts(data.soldCount, data.availableCount);

      if (lastUpdatedEl) {
        const label = formatRefreshTime(data.refreshedAt);
        lastUpdatedEl.textContent = label
          ? `Last refreshed: ${label}`
          : "Last refreshed just now";
      }
    } catch (_error) {
      // Keep the page stable if polling fails temporarily.
    }
  }

  refreshSeatStatuses();
  window.setInterval(refreshSeatStatuses, 10000);
})();
