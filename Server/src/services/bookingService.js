const { BookingSeat, BOOKING_SEAT_STATUS } = require("../models/BookingSeat");
const Screening = require("../models/Screening");
const Hall = require("../models/Hall");
const { requireEntity } = require("../utils/controllerHelpers");
const { getScreeningStartTimeBucket } = require("./screeningService");

function normalizeQueryString(value) {
  return typeof value === "string" ? value.trim() : "";
}

function buildBookingFilters(query = {}) {
  return {
    customerQuery: normalizeQueryString(query.customer),
    movieQuery: normalizeQueryString(query.movie),
    date: normalizeQueryString(query.date),
    screeningId: normalizeQueryString(query.screeningId),
    hallId: normalizeQueryString(query.hallId),
  };
}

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
      grouped.set(key, {
        bookingId: String(seatDoc._id),
        customerName:
          seatDoc?.customer?.username || seatDoc?.customer?.email || "Guest",
        customerEmail: seatDoc?.customer?.email || "",
        movieTitle: seatDoc?.screening?.movie?.title || "Unknown Movie",
        screeningDateTime: seatDoc?.screening?.startAt || null,
        hallName: seatDoc?.screening?.hall?.name || "Unknown Hall",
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

    if (!matchesDate(row.screeningDateTime, filters.date)) {
      return false;
    }

    return true;
  });
}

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

async function getBookingSeatRows() {
  const seatDocs = await BookingSeat.find({})
    .populate({ path: "customer", select: "username email" })
    .populate({
      path: "screening",
      select: "movie hall startAt",
      populate: [
        { path: "movie", select: "title" },
        { path: "hall", select: "name" },
      ],
    })
    .sort({ createdAt: -1, _id: -1 })
    .lean();

  return toBookingSummaryRows(seatDocs);
}

async function getCustomerBookingHistory(customerId) {
  const seatDocs = await BookingSeat.find({
    customer: customerId,
    status: BOOKING_SEAT_STATUS.SOLD,
  })
    .populate({
      path: "screening",
      select: "movie hall startAt",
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
    status: BOOKING_SEAT_STATUS.SOLD,
  }));
}

function normalizeCustomerBookingTab(tab) {
  const normalized = String(tab || "").trim().toLowerCase();
  if (normalized === "completed") {
    return "completed";
  }
  return "upcoming";
}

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

async function getBookingDetailBySeatId(bookingSeatId) {
  const representativeSeat = await requireEntity(
    BookingSeat,
    bookingSeatId,
    "Booking",
    {
      populate: [
        { path: "customer", select: "username email" },
        {
          path: "screening",
          select: "movie hall startAt",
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

  return {
    bookingId: String(representativeSeat._id),
    customerName:
      representativeSeat?.customer?.username ||
      representativeSeat?.customer?.email ||
      "Guest",
    customerEmail: representativeSeat?.customer?.email || "",
    movieTitle: representativeSeat?.screening?.movie?.title || "Unknown Movie",
    screeningDateTime: representativeSeat?.screening?.startAt || null,
    hallName: representativeSeat?.screening?.hall?.name || "Unknown Hall",
    hallType: representativeSeat?.screening?.hall?.hallType || "",
    seats: seatNumbers,
    totalPaid,
    status: representativeSeat.status,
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
