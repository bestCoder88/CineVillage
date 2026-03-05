(function () {
  const root = document.querySelector("[data-seat-editor]");

  if (!root) {
    return;
  }

  // Constants must be defined before any function calls that use them
  const seatTypes = {
    standard: {
      icon: "fa-couch",
      label: "Standard",
      className: "seat-standard",
    },
    wheelchair: {
      icon: "fa-couch",
      label: "Wheelchair",
      className: "seat-wheelchair",
    },
  };

  const orderedSeatTypes = Object.keys(seatTypes);

  initSeatEditor(root);

  function initSeatEditor(editorRoot) {
    const elements = getEditorElements(editorRoot);

    if (!elements) {
      return;
    }

    const state = {
      rows: readInitialRows(elements.initialRows),
    };

    bindEvents(elements, state);
    renderEditor(elements, state);
  }

  function getEditorElements(editorRoot) {
    const elements = {
      form: editorRoot,
      rowList: editorRoot.querySelector("[data-seat-editor-row-list]"),
      seatMap: editorRoot.querySelector("[data-seat-editor-map]"),
      seatRowsInput: editorRoot.querySelector("[data-seat-editor-input]"),
      addRowButton: editorRoot.querySelector("[data-seat-editor-add-row]"),
      initialRows: editorRoot.querySelector("[data-seat-editor-initial]"),
      generateButton: editorRoot.querySelector("[data-seat-editor-generate]"),
      summaryHeadline: editorRoot.querySelector(
        "[data-seat-editor-summary-headline]",
      ),
      summaryTotal: editorRoot.querySelector(
        "[data-seat-editor-summary-total]",
      ),
      summaryWheelchair: editorRoot.querySelector(
        "[data-seat-editor-summary-wheelchair]",
      ),
      quickRowsInput: editorRoot.querySelector("[data-seat-editor-quick-rows]"),
      quickSeatsInput: editorRoot.querySelector(
        "[data-seat-editor-quick-seats]",
      ),
      quickWheelchairInput: editorRoot.querySelector(
        "[data-seat-editor-quick-wheelchair]",
      ),
    };

    if (
      !elements.form ||
      !elements.rowList ||
      !elements.seatMap ||
      !elements.seatRowsInput ||
      !elements.addRowButton ||
      !elements.initialRows
    ) {
      return null;
    }

    return elements;
  }

  function getSeatTypeConfig(type) {
    return seatTypes[type] || seatTypes.standard;
  }

  function createDefaultRows() {
    return ["A", "B", "C"].map((rowName) => ({
      row: rowName,
      seats: Array.from({ length: 10 }, (_, index) => ({
        number: index + 1,
        type: "standard",
      })),
    }));
  }

  function normalizeRows(candidateRows) {
    if (!Array.isArray(candidateRows)) {
      return createDefaultRows();
    }

    const normalizedRows = candidateRows
      .map((row, rowIndex) => {
        const rowName =
          typeof row.row === "string" && row.row.trim() !== ""
            ? row.row
            : `Row ${rowIndex + 1}`;

        const seats = Array.isArray(row.seats)
          ? row.seats
              .map((seat, seatIndex) => ({
                number:
                  Number.isInteger(seat.number) && seat.number > 0
                    ? seat.number
                    : seatIndex + 1,
                type: orderedSeatTypes.includes(seat.type)
                  ? seat.type
                  : "standard",
              }))
              .sort((left, right) => left.number - right.number)
          : [];

        return {
          row: rowName,
          seats: seats.length > 0 ? seats : [{ number: 1, type: "standard" }],
        };
      })
      .filter((row) => row.row);

    return normalizedRows.length > 0 ? normalizedRows : createDefaultRows();
  }

  function readInitialRows(initialRowsElement) {
    try {
      const parsed = JSON.parse(initialRowsElement.textContent || "[]");
      return normalizeRows(parsed);
    } catch (error) {
      return createDefaultRows();
    }
  }

  function getNextRowLabel(rows) {
    if (rows.length === 0) {
      return "A";
    }

    const lastLabel = rows[rows.length - 1].row || "A";
    const lastChar = lastLabel.trim().slice(-1).toUpperCase() || "A";
    const nextCharCode = lastChar.charCodeAt(0) + 1;

    if (nextCharCode > 90) {
      return `Row ${rows.length + 1}`;
    }

    return String.fromCharCode(nextCharCode);
  }

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function syncHiddenInput(elements, state) {
    elements.seatRowsInput.value = JSON.stringify(state.rows);
  }

  function renderPreview(elements, state) {
    if (!window.SeatPreview || !window.SeatPreview.renderSeatPreviewHTML) {
      return;
    }

    elements.seatMap.innerHTML = window.SeatPreview.renderSeatPreviewHTML(
      state.rows,
      {
        compact: false,
        showRightLabel: true,
      },
    );
  }

  function renderRows(elements, state) {
    elements.rowList.innerHTML = state.rows
      .map(
        (row, rowIndex) => `
          <div class="row-builder">
            <div class="row-header">
              <input
                type="text"
                class="row-input"
                value="${escapeHtml(row.row)}"
                data-action="rename-row"
                data-row-index="${rowIndex}"
                placeholder="Row"
              />
              <button type="button" class="btn-icon" data-action="add-seat" data-row-index="${rowIndex}">
                <i class="fas fa-plus-circle"></i>
              </button>
              <button type="button" class="btn-icon" data-action="remove-seat" data-row-index="${rowIndex}">
                <i class="fas fa-minus-circle"></i>
              </button>
              <button type="button" class="btn-icon btn-delete" data-action="delete-row" data-row-index="${rowIndex}">
                <i class="fas fa-trash"></i>
              </button>
            </div>
            <div class="seat-grid">
              ${row.seats
                .map((seat, seatIndex) => {
                  const seatType = getSeatTypeConfig(seat.type);
                  return `
                    <button
                      type="button"
                      class="seat-item ${seatType.className}"
                      data-action="cycle-seat-type"
                      data-row-index="${rowIndex}"
                      data-seat-index="${seatIndex}"
                      title="Click to change type: ${seatType.label}"
                    >
                      <i class="fas ${seatType.icon}"></i>
                      <span class="seat-number">${seat.number}</span>
                    </button>
                  `;
                })
                .join("")}
            </div>
          </div>
        `,
      )
      .join("");
  }

  function renderSummary(elements, state) {
    const numRows = state.rows.length;
    const totalSeats = state.rows.reduce(
      (sum, row) => sum + row.seats.length,
      0,
    );
    const wheelchairSeats = state.rows.reduce(
      (sum, row) =>
        sum + row.seats.filter((s) => s.type === "wheelchair").length,
      0,
    );
    const seatsPerRow = numRows > 0 ? Math.round(totalSeats / numRows) : 0;

    if (elements.summaryHeadline) {
      elements.summaryHeadline.textContent = `${numRows} ${numRows === 1 ? "Row" : "Rows"} × ${seatsPerRow} ${seatsPerRow === 1 ? "Seat" : "Seats"}`;
    }
    if (elements.summaryTotal) {
      elements.summaryTotal.textContent = totalSeats;
    }
    if (elements.summaryWheelchair) {
      elements.summaryWheelchair.textContent = wheelchairSeats;
    }
  }

  function renderEditor(elements, state) {
    renderRows(elements, state);
    renderPreview(elements, state);
    renderSummary(elements, state);
    syncHiddenInput(elements, state);
  }

  function handleGenerate(elements, state) {
    const numRows = Math.max(
      1,
      Math.min(26, parseInt(elements.quickRowsInput.value, 10) || 10),
    );
    const seatsPerRow = Math.max(
      1,
      Math.min(50, parseInt(elements.quickSeatsInput.value, 10) || 15),
    );
    const wheelchairPerRow = Math.max(
      0,
      Math.min(
        seatsPerRow,
        parseInt(elements.quickWheelchairInput.value, 10) || 0,
      ),
    );

    state.rows = Array.from({ length: numRows }, (_, i) => ({
      row: String.fromCharCode(65 + i),
      seats: Array.from({ length: seatsPerRow }, (_, j) => ({
        number: j + 1,
        type: j >= seatsPerRow - wheelchairPerRow ? "wheelchair" : "standard",
      })),
    }));

    renderEditor(elements, state);
  }

  function bindEvents(elements, state) {
    if (elements.generateButton) {
      elements.generateButton.addEventListener("click", () => {
        handleGenerate(elements, state);
      });
    }

    elements.addRowButton.addEventListener("click", () => {
      state.rows.push({
        row: getNextRowLabel(state.rows),
        seats: Array.from({ length: 10 }, (_, index) => ({
          number: index + 1,
          type: "standard",
        })),
      });

      renderEditor(elements, state);
    });

    elements.rowList.addEventListener("input", (event) => {
      if (event.target.dataset.action !== "rename-row") {
        return;
      }

      const rowIndex = Number(event.target.dataset.rowIndex);
      const row = state.rows[rowIndex];

      if (!row) {
        return;
      }

      row.row = event.target.value;
      renderPreview(elements, state);
      syncHiddenInput(elements, state);
    });

    elements.rowList.addEventListener("click", (event) => {
      const actionTarget = event.target.closest("[data-action]");

      if (!actionTarget) {
        return;
      }

      const rowIndex = Number(actionTarget.dataset.rowIndex);
      const row = state.rows[rowIndex];

      if (!row) {
        return;
      }

      switch (actionTarget.dataset.action) {
        case "add-seat": {
          const nextNumber =
            row.seats.length > 0
              ? row.seats[row.seats.length - 1].number + 1
              : 1;
          row.seats.push({ number: nextNumber, type: "standard" });
          renderEditor(elements, state);
          break;
        }
        case "remove-seat": {
          if (row.seats.length > 1) {
            row.seats.pop();
            renderEditor(elements, state);
          }
          break;
        }
        case "delete-row": {
          if (window.confirm("Delete this row?")) {
            state.rows.splice(rowIndex, 1);
            renderEditor(elements, state);
          }
          break;
        }
        case "cycle-seat-type": {
          const seatIndex = Number(actionTarget.dataset.seatIndex);
          const seat = row.seats[seatIndex];

          if (!seat) {
            return;
          }

          const currentTypeIndex = orderedSeatTypes.indexOf(seat.type);
          seat.type =
            orderedSeatTypes[(currentTypeIndex + 1) % orderedSeatTypes.length];
          renderEditor(elements, state);
          break;
        }
        default:
          break;
      }
    });

    elements.form.addEventListener("submit", () => {
      syncHiddenInput(elements, state);
    });
  }
})();
