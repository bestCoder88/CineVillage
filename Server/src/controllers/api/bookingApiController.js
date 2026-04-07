const mongoose = require("mongoose");
const { success, fail } = require("../../utils/apiResponse");
const Screening = require("../../models/Screening");
const {
  BookingSeat,
  BOOKING_SEAT_STATUS,
} = require("../../models/BookingSeat");
const { asyncHandler } = require("../../utils/controllerHelpers");
const { getPriceByHallType } = require("../../services/screeningService");
const { SCREENING_STATUS } = require("../../config/constants");
const {
  getCustomerBookingHistory,
  filterCustomerBookingHistoryByTab,
} = require("../../services/bookingService");
const {
  claimSeatsAtomically,
  releaseSeatReservation,
  finalizeSeatReservation,
  normalizeSeatNumbers: normalizeReservationSeats,
} = require("../../services/seatReservationService");

function normalizeSeatNumber(value) {
  return String(value || "").trim().toUpperCase();
}

function normalizeContactField(value) {
  return String(value || "").trim();
}

// Normalizes and deduplicates submitted seat numbers for validation and conflict checks.
function normalizeSeatNumbers(inputSeatNumbers) {
  if (!Array.isArray(inputSeatNumbers)) {
    return { seatNumbers: [], hasDuplicates: false };
  }

  const seatNumbers = inputSeatNumbers
    .map(normalizeSeatNumber)
    .filter((seatNumber) => seatNumber.length > 0);

  const uniqueSeatNumbers = [...new Set(seatNumbers)];

  return {
    seatNumbers: uniqueSeatNumbers,
    hasDuplicates: uniqueSeatNumbers.length !== seatNumbers.length,
  };
}

// Builds a time-window query to group all seats created in one booking.
function buildBookingGroupQuery(representativeSeat) {
  const centerTime = new Date(representativeSeat.createdAt).getTime();

  return {
    screening: representativeSeat.screening?._id || representativeSeat.screening,
    customer: representativeSeat.customer?._id || representativeSeat.customer || null,
    status: representativeSeat.status,
    createdAt: {
      $gte: new Date(centerTime - 2000),
      $lte: new Date(centerTime + 2000),
    },
  };
}

// Validates payload, claims seats atomically, and finalizes a sold booking.
exports.createBooking = asyncHandler(async (req, res) => {
  const screeningId = String(req.body?.screeningId || "").trim();
  const fullName = normalizeContactField(req.body?.fullName);
  const mobile = normalizeContactField(req.body?.mobile);
  const email = normalizeContactField(req.body?.email).toLowerCase();
  const { seatNumbers, hasDuplicates } = normalizeSeatNumbers(
    req.body?.seatNumbers,
  );

  if (!mongoose.Types.ObjectId.isValid(screeningId)) {
    return fail(res, {
      status: 400,
      code: "VALIDATION_ERROR",
      message: "Valid screeningId is required.",
    });
  }
 // reject duplicate seat numbers in the request
  if (hasDuplicates) {
    return fail(res, {
      status: 400,
      code: "VALIDATION_ERROR",
      message: "Duplicate seat numbers are not allowed.",
    });
  }

  if (seatNumbers.length === 0) {
    return fail(res, {
      status: 400,
      code: "VALIDATION_ERROR",
      message: "At least one seat must be selected.",
    });
  }

  if (!fullName) {
    return fail(res, {
      status: 400,
      code: "VALIDATION_ERROR",
      message: "Full name is required.",
    });
  }

  if (!mobile) {
    return fail(res, {
      status: 400,
      code: "VALIDATION_ERROR",
      message: "Mobile number is required.",
    });
  }

  if (!email || !email.includes("@")) {
    return fail(res, {
      status: 400,
      code: "VALIDATION_ERROR",
      message: "Valid email is required.",
    });
  }

  let reservationToken = null;
  const normalizedSeatNumbers = normalizeReservationSeats(seatNumbers);

  try {
    const screening = await Screening.findById(screeningId).populate(
      "hall",
      "hallType",
    );

    if (!screening) {
      return fail(res, {
        status: 404,
        code: "NOT_FOUND",
        message: "Screening not found.",
      });
    }

    if (screening.status === SCREENING_STATUS.CANCELLED) {
      return fail(res, {
        status: 409,
        code: "SCREENING_CANCELLED",
        message: "This screening has been cancelled.",
      });
    }

    const price = await getPriceByHallType(screening.hall?.hallType);
    const customerId = req.apiCustomer?.id;
    if (!customerId) {
      return fail(res, {
        status: 401,
        code: "UNAUTHORIZED",
        message: "Authentication required.",
      });
    }

    const hasExistingSoldSeat = await BookingSeat.exists({
      screening: screening._id,
      status: BOOKING_SEAT_STATUS.SOLD,
      seatNumber: { $in: normalizedSeatNumbers },
    });

    if (hasExistingSoldSeat) {
      return fail(res, {
        status: 409,
        code: "SEAT_CONFLICT",
        message: "One or more selected seats are no longer available.",
      });
    }

    const reservation = await claimSeatsAtomically({
      screeningId: screening._id,
      seatNumbers: normalizedSeatNumbers,
      customerId,
    });

    if (!reservation.claimed) {
      return fail(res, {
        status: 409,
        code: "SEAT_CONFLICT",
        message: "One or more selected seats are no longer available.",
      });
    }

    reservationToken = reservation.token;

    const docs = normalizedSeatNumbers.map((seatNumber) => ({
      screening: screening._id,
      customer: customerId,
      seatNumber,
      status: BOOKING_SEAT_STATUS.SOLD,
      price,
      contactName: fullName,
      contactMobile: mobile,
      contactEmail: email,
    }));

    const insertedSeats = await BookingSeat.insertMany(docs, {
      ordered: true,
    });

    await finalizeSeatReservation({
      screeningId: screening._id,
      token: reservationToken,
      seatNumbers: normalizedSeatNumbers,
    });

    return success(res, {
      status: 201,
      message: "Seats sold successfully.",
      data: {
        screeningId: String(screening._id),
        bookingId: String(insertedSeats[0]?._id || ""),
        seatNumbers: insertedSeats.map((item) => item.seatNumber),
        status: BOOKING_SEAT_STATUS.SOLD,
        totalPaid: insertedSeats.reduce(
          (sum, seat) => sum + Number(seat.price || 0),
          0,
        ),
      },
    });
  } catch (error) {
    if (reservationToken) {
      try {
        await releaseSeatReservation({
          screeningId,
          token: reservationToken,
        });
      } catch (releaseError) {
        console.error("Failed to release seat reservation:", releaseError);
      }
    }

    const writeErrors = Array.isArray(error?.writeErrors) ? error.writeErrors : [];
    const hasDuplicateWriteError = writeErrors.some(
      (entry) => entry?.code === 11000,
    );

    if (
      error?.code === 11000 ||
      error?.name === "MongoBulkWriteError" ||
      hasDuplicateWriteError
    ) {
      return fail(res, {
        status: 409,
        code: "SEAT_CONFLICT",
        message: "One or more selected seats are no longer available.",
      });
    }

    throw error;
  }
});

// Returns the authenticated customer's booking history filtered by tab.
exports.listMyBookings = asyncHandler(async (req, res) => {
  const customerId = req.apiCustomer?.id;
  if (!customerId) {
    return fail(res, {
      status: 401,
      code: "UNAUTHORIZED",
      message: "Authentication required.",
    });
  }

  const bookings = await getCustomerBookingHistory(customerId);
  const { selectedTab, rows } = filterCustomerBookingHistoryByTab(
    bookings,
    req.query?.tab,
  );

  return success(res, {
    message: "Bookings fetched successfully.",
    data: rows,
    meta: {
      tab: selectedTab,
      total: rows.length,
    },
  });
});

// Returns one booking detail
exports.getBookingById = asyncHandler(async (req, res) => {
  const bookingSeatId = String(req.params.id || "").trim();
  if (!mongoose.Types.ObjectId.isValid(bookingSeatId)) {
    return fail(res, {
      status: 404,
      code: "NOT_FOUND",
      message: "Booking not found.",
    });
  }

  const representativeSeat = await BookingSeat.findById(bookingSeatId)
    .populate({ path: "customer", select: "username email" })
    .populate({
      path: "screening",
      select: "movie hall startAt",
      populate: [
        { path: "movie", select: "title" },
        { path: "hall", select: "name hallType" },
      ],
    })
    .lean();

  if (!representativeSeat) {
    return fail(res, {
      status: 404,
      code: "NOT_FOUND",
      message: "Booking not found.",
    });
  }

  const requesterId = String(req.apiCustomer?.id || "");
  const ownerId = String(
    representativeSeat.customer?._id || representativeSeat.customer || "",
  );

  if (!ownerId || ownerId !== requesterId) {
    return fail(res, {
      status: 404,
      code: "NOT_FOUND",
      message: "Booking not found.",
    });
  }

  if (representativeSeat.status !== BOOKING_SEAT_STATUS.SOLD) {
    return fail(res, {
      status: 404,
      code: "NOT_FOUND",
      message: "Booking not found.",
    });
  }

  const seats = await BookingSeat.find(buildBookingGroupQuery(representativeSeat))
    .sort({ seatNumber: 1, createdAt: 1 })
    .lean();

  const seatNumbers = seats
    .map((seat) => String(seat.seatNumber || "").toUpperCase())
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

  const totalPaid = seats.reduce((sum, seat) => sum + Number(seat.price || 0), 0);

  return success(res, {
    message: "Booking fetched successfully.",
    data: {
      bookingId: String(representativeSeat._id),
      screeningId: String(
        representativeSeat.screening?._id || representativeSeat.screening || "",
      ),
      status: representativeSeat.status,
      seatNumbers,
      totalPaid,
      createdAt: representativeSeat.createdAt,
      customer: {
        id: ownerId,
        username: representativeSeat.customer?.username || "",
        email: representativeSeat.customer?.email || "",
      },
      screening: {
        id: String(
          representativeSeat.screening?._id || representativeSeat.screening || "",
        ),
        startAt: representativeSeat.screening?.startAt || null,
        movie: representativeSeat.screening?.movie
          ? {
              id: String(representativeSeat.screening.movie._id),
              title: representativeSeat.screening.movie.title,
            }
          : null,
        hall: representativeSeat.screening?.hall
          ? {
              id: String(representativeSeat.screening.hall._id),
              name: representativeSeat.screening.hall.name,
              hallType: representativeSeat.screening.hall.hallType || "Standard",
            }
          : null,
      },
    },
  });
});
