(function () {
  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function normalizeRows(rows) {
    if (!Array.isArray(rows)) {
      return [];
    }

    return rows
      .map((row) => ({
        row: typeof row?.row === "string" ? row.row : "",
        seats: Array.isArray(row?.seats) ? row.seats : [],
      }))
      .filter((row) => row.row && row.seats.length > 0);
  }

  function getSeatIconClass(type) {
    return type === "wheelchair"
      ? "fas fa-wheelchair seat-icon seat-wheelchair"
      : "fas fa-couch seat-icon seat-standard";
  }

  function renderSeatPreviewHTML(rows, options = {}) {
    const normalizedRows = normalizeRows(rows);
    const compact = options.compact !== false;
    const showRightLabel = Boolean(options.showRightLabel);

    const rowClass = compact ? "seat-row compact" : "seat-row";

    return normalizedRows
      .map((row) => {
        const label = `<span class=\"row-label\">${escapeHtml(row.row)}</span>`;
        const seats = row.seats
          .map((seat) => `<i class=\"${getSeatIconClass(seat?.type)}\"></i>`)
          .join("");

        return `
          <div class=\"${rowClass}\">
            ${label}
            <div class=\"seats\">${seats}</div>
            ${showRightLabel ? label : ""}
          </div>
        `;
      })
      .join("");
  }

  function renderIntoElement(element) {
    const encodedRows = element.dataset.seatRows || "";
    const encodedOptions = element.dataset.seatPreviewOptions || "";

    let rows = [];
    let options = {};

    try {
      rows = JSON.parse(decodeURIComponent(encodedRows));
    } catch (_error) {
      rows = [];
    }

    try {
      options = encodedOptions
        ? JSON.parse(decodeURIComponent(encodedOptions))
        : {};
    } catch (_error) {
      options = {};
    }

    element.innerHTML = renderSeatPreviewHTML(rows, options);
  }

  function hydratePreviews() {
    const previewContainers = document.querySelectorAll("[data-seat-preview]");
    previewContainers.forEach(renderIntoElement);
  }

  window.SeatPreview = {
    renderSeatPreviewHTML,
    hydratePreviews,
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", hydratePreviews);
  } else {
    hydratePreviews();
  }
})();
