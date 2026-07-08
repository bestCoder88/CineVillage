const { BookingSeat, BOOKING_SEAT_STATUS } = require("../models/BookingSeat");
const Screening = require("../models/Screening");
const Hall = require("../models/Hall");
const { SCREENING_STATUS } = require("../config/constants");
const { requireEntity } = require("../utils/controllerHelpers");
const { getScreeningStartTimeBucket } = require("./screeningService");

// Trims query input and guarantees a string value.
function normalizeQueryString(value) {
  return typeof value === "string" ? value.trim() : "";
}

// Normalizes booking filter values from raw query params.
function buildBookingFilters(query = {}) {
  return {
    customerQuery: normalizeQueryString(query.customer),
    movieQuery: normalizeQueryString(query.movie),
    date: normalizeQueryString(query.date),
    screeningId: normalizeQueryString(query.screeningId),
    hallId: normalizeQueryString(query.hallId),
  };
}

// Builds a stable grouping key for seats that belong to one booking transaction.
function buildGroupKey(bookingSeat) {
  const screeningId = String(
    bookingSeat?.screening?._id || bookingSeat?.screening || "",
  );
  const customerId = bookingSeat?.customer
    ? String(bookingSeat.customer?._id || bookingSeat.customer)
    : "guest";
  const status = String(bookingSeat?.status || "");

  const createdAtSecond = new Date(bookingSeat?.createdAt || Date.now())
    .toISOString()
    .slice(0, 19);

  return [screeningId, customerId, status, `created:${createdAtSecond}`].join(
    "|",
  );
}

// Detects whether a customer record represents a soft-deleted account.
function isCustomerSoftDeleted(customer) {
  if (!customer) {
    return false;
  }

  if (customer.isActive === false) {
    return true;
  }

  const username = String(customer.username || "").toLowerCase();
  const email = String(customer.email || "").toLowerCase();

  return (
    username.startsWith("deleted_") || email.endsWith("@deactivated.local")
  );
}

// Converts customer data into admin-safe display fields.
function formatCustomerForAdmin(customer) {
  if (!customer) {
    return {
      customerName: "Guest",
      customerEmail: "",
      customerDeleted: false,
    };
  }

  if (isCustomerSoftDeleted(customer)) {
    return {
      customerName: "Deleted User",
      customerEmail: "",
      customerDeleted: true,
    };
  }

  return {
    customerName: customer.username || customer.email || "Guest",
    customerEmail: customer.email || "",
    customerDeleted: false,
  };
}

// Aggregates seat-level booking docs into booking summary rows.
function toBookingSummaryRows(seatDocs) {
  const grouped = new Map();

  seatDocs.forEach((seatDoc) => {
    const key = buildGroupKey(seatDoc);
    const screeningId = String(
      seatDoc?.screening?._id || seatDoc?.screening || "",
    );
    const hallId = String(
      seatDoc?.screening?.hall?._id || seatDoc?.screening?.hall || "",
    );

    if (!grouped.has(key)) {
      const customerInfo = formatCustomerForAdmin(seatDoc?.customer);
      grouped.set(key, {
        bookingId: String(seatDoc._id),
        customerName: customerInfo.customerName,
        customerEmail: customerInfo.customerEmail,
        customerDeleted: customerInfo.customerDeleted,
        movieTitle: seatDoc?.screening?.movie?.title || "Unknown Movie",
        screeningDateTime: seatDoc?.screening?.startAt || null,
        hallName: seatDoc?.screening?.hall?.name || "Unknown Hall",
        screeningStatus: seatDoc?.screening?.status || "",
        cancellationReason: seatDoc?.screening?.cancellationReason || "",
        transactionStatus:
          seatDoc?.screening?.status === SCREENING_STATUS.CANCELLED
            ? "refunded"
            : "completed",
        hallId,
        screeningId,
        seats: [],
        totalPaid: 0,
        createdAt: seatDoc?.createdAt || null,
      });
    }

    const row = grouped.get(key);

    if (seatDoc?.seatNumber) {
      row.seats.push(String(seatDoc.seatNumber).toUpperCase());
    }

    row.totalPaid += Number(seatDoc?.price || 0);

    if (
      row.createdAt &&
      seatDoc?.createdAt &&
      new Date(seatDoc.createdAt) < new Date(row.createdAt)
    ) {
      row.createdAt = seatDoc.createdAt;
    }
  });

  return [...grouped.values()]
    .map((row) => ({
      ...row,
      seats: row.seats.sort((a, b) =>
        a.localeCompare(b, undefined, { numeric: true }),
      ),
    }))
    .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
}

// Checks whether a date value matches a YYYY-MM-DD filter.
function matchesDate(dateValue, dateFilterYmd) {
  if (!dateValue || !dateFilterYmd) {
    return true;
  }

  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) {
    return false;
  }

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}` === dateFilterYmd;
}

// Applies customer/movie/date/screening/hall filters to booking summary rows.
function filterBookingRows(rows, filters) {
  const customerQueryLower = filters.customerQuery.toLowerCase();
  const movieQueryLower = filters.movieQuery.toLowerCase();

  return rows.filter((row) => {
    if (
      customerQueryLower &&
      !String(row.customerName || "")
        .toLowerCase()
        .includes(customerQueryLower) &&
      !String(row.customerEmail || "")
        .toLowerCase()
        .includes(customerQueryLower)
    ) {
      return false;
    }

    if (
      movieQueryLower &&
      !String(row.movieTitle || "").toLowerCase().includes(movieQueryLower)
    ) {
      return false;
    }

    if (
      filters.screeningId &&
      String(row.screeningId) !== String(filters.screeningId)
    ) {
      return false;
    }

    if (filters.hallId && String(row.hallId) !== String(filters.hallId)) {
      return false;
    }

    if (!matchesDate(row.createdAt, filters.date)) {
      return false;
    }

    return true;
  });
}

// Loads screening and hall options used by admin booking pages.
async function loadBookingsPageOptions() {
  const [screenings, halls] = await Promise.all([
    Screening.find({})
      .populate({ path: "movie", select: "title" })
      .populate({ path: "hall", select: "name" })
      .sort({ startAt: -1 })
      .lean(),
    Hall.find({}).select("name").sort({ name: 1 }).lean(),
  ]);

  return { screenings, halls };
}

// Fetches booking-seat docs and converts them into grouped booking rows.
async function getBookingSeatRows() {
  const seatDocs = await BookingSeat.find({})
    .populate({ path: "customer", select: "username email isActive" })
    .populate({
      path: "screening",
      select: "movie hall startAt status cancellationReason",
      populate: [
        { path: "movie", select: "title" },
        { path: "hall", select: "name" },
      ],
    })
    .sort({ createdAt: -1, _id: -1 })
    .lean();

  return toBookingSummaryRows(seatDocs);
}

// Returns grouped sold bookings for a specific customer.
async function getCustomerBookingHistory(customerId) {
  const seatDocs = await BookingSeat.find({
    customer: customerId,
    status: BOOKING_SEAT_STATUS.SOLD,
  })
    .populate({
      path: "screening",
      select: "movie hall startAt status cancellationReason",
      populate: [
        { path: "movie", select: "title" },
        { path: "hall", select: "name hallType" },
      ],
    })
    .sort({ createdAt: -1, _id: -1 })
    .lean();

  const rows = toBookingSummaryRows(seatDocs);

  return rows.map((row) => ({
    bookingId: row.bookingId,
    screeningId: row.screeningId,
    movieTitle: row.movieTitle,
    screeningDateTime: row.screeningDateTime,
    hallName: row.hallName,
    seats: row.seats,
    totalPaid: row.totalPaid,
    createdAt: row.createdAt,
    status:
      row.screeningStatus === SCREENING_STATUS.CANCELLED
        ? SCREENING_STATUS.CANCELLED
        : BOOKING_SEAT_STATUS.SOLD,
    cancellationReason: row.cancellationReason || "",
  }));
}

// Normalizes booking-history tab input to a supported value.
function normalizeCustomerBookingTab(tab) {
  const normalized = String(tab || "").trim().toLowerCase();
  if (normalized === "completed") {
    return "completed";
  }
  return "upcoming";
}

// Filters customer booking history by upcoming/completed tab.
function filterCustomerBookingHistoryByTab(rows, tab) {
  const selectedTab = normalizeCustomerBookingTab(tab);
  const now = new Date();

  const filteredRows = rows.filter((row) => {
    const bucket = getScreeningStartTimeBucket(
      { startAt: row.screeningDateTime },
      now,
    );
    return bucket === selectedTab;
  });

  return {
    selectedTab,
    rows: filteredRows,
  };
}

// Builds the admin bookings list payload with filters, rows, and summary stats.
async function getBookingsListData(rawQuery = {}) {
  const filters = buildBookingFilters(rawQuery);
  const [rows, options] = await Promise.all([
    getBookingSeatRows(),
    loadBookingsPageOptions(),
  ]);

  const bookings = filterBookingRows(rows, filters);

  return {
    filters,
    bookings,
    screenings: options.screenings,
    halls: options.halls,
    summary: {
      totalBookings: bookings.length,
      totalSeats: bookings.reduce((sum, row) => sum + row.seats.length, 0),
      totalRevenue: bookings.reduce((sum, row) => sum + row.totalPaid, 0),
    },
  };
}

// Resolves one booking detail view by a representative booking-seat document.
async function getBookingDetailBySeatId(bookingSeatId) {
  const representativeSeat = await requireEntity(
    BookingSeat,
    bookingSeatId,
    "Booking",
    {
      populate: [
        { path: "customer", select: "username email isActive" },
        {
          path: "screening",
          select: "movie hall startAt status cancellationReason",
          populate: [
            { path: "movie", select: "title" },
            { path: "hall", select: "name hallType" },
          ],
        },
      ],
    },
  );

  const query = {
    screening: representativeSeat.screening?._id || representativeSeat.screening,
    customer: representativeSeat.customer
      ? representativeSeat.customer?._id || representativeSeat.customer
      : null,
    status: representativeSeat.status,
    createdAt: {
      $gte: new Date(new Date(representativeSeat.createdAt).getTime() - 2000),
      $lte: new Date(new Date(representativeSeat.createdAt).getTime() + 2000),
    },
  };

  const seats = await BookingSeat.find(query)
    .sort({ seatNumber: 1, createdAt: 1 })
    .lean();

  const seatNumbers = seats
    .map((seat) => String(seat.seatNumber || "").toUpperCase())
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

  const totalPaid = seats.reduce(
    (sum, seat) => sum + Number(seat.price || 0),
    0,
  );

  const createdAt = seats.reduce((earliest, seat) => {
    if (!earliest) return seat.createdAt;
    return new Date(seat.createdAt) < new Date(earliest)
      ? seat.createdAt
      : earliest;
  }, null);

  const customerInfo = formatCustomerForAdmin(representativeSeat?.customer);
  const contactName = String(representativeSeat?.contactName || "").trim();
  const contactMobile = String(representativeSeat?.contactMobile || "").trim();
  const contactEmail = String(representativeSeat?.contactEmail || "").trim();
  const isScreeningCancelled =
    representativeSeat?.screening?.status === SCREENING_STATUS.CANCELLED;
  const originalTotalPaid = totalPaid;
  const refundedAmount = isScreeningCancelled ? originalTotalPaid : 0;
  const netTotalPaid = isScreeningCancelled ? 0 : originalTotalPaid;
  const transactionStatus = isScreeningCancelled ? "refunded" : "completed";

  return {
    bookingId: String(representativeSeat._id),
    customerName: contactName || customerInfo.customerName,
    customerEmail: contactEmail || customerInfo.customerEmail,
    customerMobile: contactMobile,
    customerDeleted: customerInfo.customerDeleted,
    movieTitle: representativeSeat?.screening?.movie?.title || "Unknown Movie",
    screeningDateTime: representativeSeat?.screening?.startAt || null,
    hallName: representativeSeat?.screening?.hall?.name || "Unknown Hall",
    hallType: representativeSeat?.screening?.hall?.hallType || "",
    seats: seatNumbers,
    totalPaid: netTotalPaid,
    originalTotalPaid,
    refundedAmount,
    isRefunded: isScreeningCancelled,
    refundReason: representativeSeat?.screening?.cancellationReason || "",
    status: transactionStatus,
    transactionStatus,
    createdAt,
  };
}

module.exports = {
  buildBookingFilters,
  getBookingsListData,
  getBookingDetailBySeatId,
  getCustomerBookingHistory,
  normalizeCustomerBookingTab,
  filterCustomerBookingHistoryByTab,
};
