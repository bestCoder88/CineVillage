const { success } = require("../../utils/apiResponse");
const Screening = require("../../models/Screening");
const {
  BookingSeat,
} = require("../../models/BookingSeat");
const { asyncHandler, requireEntity } = require("../../utils/controllerHelpers");
const {
  getPriceByHallType,
  buildSeatLayoutSnapshot,
  buildSeatStatuses,
} = require("../../services/screeningService");

exports.listScreenings = (req, res) => {
  return success(res, {
    message: "Stub response: list screenings",
    data: [],
    meta: {
      stub: true,
      pagination: {
        page: 1,
        pageSize: 20,
        total: 0,
        totalPages: 1,
        hasPrev: false,
        hasNext: false,
      },
    },
  });
};

exports.getScreeningById = asyncHandler(async (req, res) => {
  const screening = await requireEntity(Screening, req.params.id, "Screening", {
    populate: ["movie", "hall"],
  });

  return success(res, {
    message: "Screening fetched successfully",
    data: {
      id: String(screening._id),
      startAt: screening.startAt,
      endAt: screening.endAt,
      price: getPriceByHallType(screening.hall?.hallType),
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

  const seatRows = screening.hall?.seatPlan?.seatRows || [];
  const soldSeatNumbers = await BookingSeat.findSoldSeatNumbersByScreening(
    screening._id,
  );

  return success(res, {
    message: "Screening seats fetched successfully",
    data: {
      screening: {
        _id: String(screening._id),
        startTime: screening.startAt,
        endTime: screening.endAt,
        price: getPriceByHallType(screening.hall?.hallType),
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
      seats: buildSeatStatuses(seatRows, soldSeatNumbers),
    },
  });
});
