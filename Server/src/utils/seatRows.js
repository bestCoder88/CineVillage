function parseSeatRows(rawSeatRows) {
  if (typeof rawSeatRows !== "string" || rawSeatRows.trim() === "") {
    return { errors: ["Seat configuration is required."], seatRows: [] };
  }

  try {
    const seatRows = JSON.parse(rawSeatRows);
    return { errors: [], seatRows };
  } catch (error) {
    return { errors: ["Seat configuration is invalid."], seatRows: [] };
  }
}

function validateSeatRows(seatRows) {
  const errors = [];

  if (!Array.isArray(seatRows) || seatRows.length === 0) {
    return ["At least one seat row is required."];
  }

  const rowLabels = new Set();

  seatRows.forEach((row, rowIndex) => {
    const rowLabel = typeof row.row === "string" ? row.row.trim() : "";

    if (!rowLabel) {
      errors.push(`Row ${rowIndex + 1} must have a name.`);
    } else {
      const normalizedLabel = rowLabel.toUpperCase();
      if (rowLabels.has(normalizedLabel)) {
        errors.push(`Row "${rowLabel}" is duplicated.`);
      }
      rowLabels.add(normalizedLabel);
    }

    if (!Array.isArray(row.seats) || row.seats.length === 0) {
      errors.push(
        `Row "${rowLabel || rowIndex + 1}" must contain at least one seat.`,
      );
      return;
    }

    const seatNumbers = new Set();

    row.seats.forEach((seat, seatIndex) => {
      if (!Number.isInteger(seat.number) || seat.number <= 0) {
        errors.push(
          `Seat ${seatIndex + 1} in row "${rowLabel || rowIndex + 1}" must have a valid positive number.`,
        );
      } else if (seatNumbers.has(seat.number)) {
        errors.push(
          `Seat number ${seat.number} is duplicated in row "${rowLabel || rowIndex + 1}".`,
        );
      } else {
        seatNumbers.add(seat.number);
      }

      if (!["standard", "wheelchair"].includes(seat.type)) {
        errors.push(
          `Seat ${seat.number || seatIndex + 1} in row "${rowLabel || rowIndex + 1}" has an invalid type.`,
        );
      }
    });
  });

  return errors;
}

function normalizeSeatRows(seatRows) {
  return seatRows.map((row) => ({
    row: row.row.trim(),
    seats: row.seats.map((seat) => ({
      number: seat.number,
      type: seat.type,
    })),
  }));
}

/**
 * Orchestrates parsing, validation, and normalization of seat rows.
 * This is the main entry point for seat row validation.
 *
 * @param {string} rawSeatRows - JSON string of seat rows from form input
 * @returns {Object} { errors: string[], normalizedSeatRows: Array }
 */
function validateAndNormalizeSeatRows(rawSeatRows) {
  // Step 1: Parse JSON
  const { errors: parseErrors, seatRows } = parseSeatRows(rawSeatRows);

  if (parseErrors.length > 0) {
    return { errors: parseErrors, normalizedSeatRows: [] };
  }

  // Step 2: Validate structure and business rules
  const validationErrors = validateSeatRows(seatRows);

  if (validationErrors.length > 0) {
    return { errors: validationErrors, normalizedSeatRows: [] };
  }

  // Step 3: Normalize data for storage
  const normalizedSeatRows = normalizeSeatRows(seatRows);

  return { errors: [], normalizedSeatRows };
}

module.exports = {
  parseSeatRows,
  validateSeatRows,
  normalizeSeatRows,
  validateAndNormalizeSeatRows,
};
