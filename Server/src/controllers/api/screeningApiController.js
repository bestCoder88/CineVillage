const { success, fail } = require("../../utils/apiResponse");
const Screening = require("../../models/Screening");
const {
  BookingSeat,
} = require("../../models/BookingSeat");
const { asyncHandler, requireEntity } = require("../../utils/controllerHelpers");
const {
  getPriceByHallType,
  buildSeatLayoutSnapshot,
  buildSeatStatuses,
  SCREENING_STATUS,
} = require("../../services/screeningService");
const {
  getActivePendingSeatNumbers,
} = require("../../services/seatReservationService");

// Returns a screening detail payload unless the screening is cancelled.
exports.getScreeningById = asyncHandler(async (req, res) => {
  const screening = await requireEntity(Screening, req.params.id, "Screening", {
    populate: ["movie", "hall"],
  });

  if (screening.status === SCREENING_STATUS.CANCELLED) {
    return fail(res, {
      status: 410,
      code: "SCREENING_CANCELLED",
      message: "This screening has been cancelled.",
    });
  }
  const price = await getPriceByHallType(screening.hall?.hallType);

  return success(res, {
    message: "Screening fetched successfully",
    data: {
      id: String(screening._id),
      startAt: screening.startAt,
      endAt: screening.endAt,
      price,
      movie: screening.movie
        ? {
            id: String(screening.movie._id),
            title: screening.movie.title,
          }
        : null,
      hall: screening.hall
        ? {
            id: String(screening.hall._id),
            name: screening.hall.name,
            hallType: screening.hall.hallType || "Standard",
          }
        : null,
    },
  });
});

// Returns seat layout and live availability for a screening checkout flow.
exports.getScreeningSeats = asyncHandler(async (req, res) => {
  const screening = await requireEntity(Screening, req.params.id, "Screening", {
    populate: [
      { path: "movie", select: "title" },
      {
        path: "hall",
        select: "name hallType seatPlan",
        populate: { path: "seatPlan", select: "seatRows" },
      },
    ],
  });

  if (screening.status === SCREENING_STATUS.CANCELLED) {
    return fail(res, {
      status: 410,
      code: "SCREENING_CANCELLED",
      message: "This screening has been cancelled.",
    });
  }

  const seatRows = screening.hall?.seatPlan?.seatRows || [];
  const price = await getPriceByHallType(screening.hall?.hallType);
  const soldSeatNumbers = await BookingSeat.findSoldSeatNumbersByScreening(
    screening._id,
  );
  const pendingSeatNumbers = getActivePendingSeatNumbers(screening);
  const unavailableSeatNumbers = [
    ...new Set([...soldSeatNumbers, ...pendingSeatNumbers]),
  ];

  return success(res, {
    message: "Screening seats fetched successfully",
    data: {
      screening: {
        _id: String(screening._id),
        startTime: screening.startAt,
        endTime: screening.endAt,
        price,
        movie: screening.movie
          ? {
              _id: String(screening.movie._id),
              title: screening.movie.title,
            }
          : null,
        hall: screening.hall
          ? {
              _id: String(screening.hall._id),
              name: screening.hall.name,
              hallType: screening.hall.hallType || "Standard",
            }
          : null,
      },
      seatLayout: buildSeatLayoutSnapshot(seatRows),
      seats: buildSeatStatuses(seatRows, unavailableSeatNumbers),
    },
  });
});
