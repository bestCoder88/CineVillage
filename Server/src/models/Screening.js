const mongoose = require("mongoose");
const { SCREENING_STATUS } = require("../config/constants");

const screeningSchema = new mongoose.Schema(
  {
    movie: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Movie",
      required: true,
    },
    hall: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Hall",
      required: true,
    },
    startAt: {
      type: Date,
      required: true,
    },
    endAt: {
      type: Date,
      required: true,
    },
    status: {
      type: String,
      enum: Object.values(SCREENING_STATUS),
      default: SCREENING_STATUS.SCHEDULED,
      index: true,
    },
    cancellationReason: {
      type: String,
      trim: true,
      default: "",
      maxlength: 300,
    },
    cancelledAt: {
      type: Date,
      default: null,
    },
    soldSeats: {
      type: [String],
      default: [],
    },
    pendingSeatReservations: {
      type: [
        new mongoose.Schema(
          {
            token: {
              type: String,
              required: true,
              trim: true,
            },
            customer: {
              type: mongoose.Schema.Types.ObjectId,
              ref: "Customer",
              required: false,
            },
            seatNumbers: {
              type: [String],
              default: [],
            },
            expiresAt: {
              type: Date,
              required: true,
            },
            createdAt: {
              type: Date,
              required: true,
            },
          },
          { _id: false },
        ),
      ],
      default: [],
    },
  },
  {
    timestamps: true,
  },
);

screeningSchema.pre("save", function normalizeSeatState() {
  const normalizeSeat = (value) => String(value || "").trim().toUpperCase();

  this.soldSeats = [...new Set((this.soldSeats || []).map(normalizeSeat).filter(Boolean))];
  this.pendingSeatReservations = (this.pendingSeatReservations || []).map((item) => ({
    ...item,
    token: String(item?.token || "").trim(),
    seatNumbers: [
      ...new Set((item?.seatNumbers || []).map(normalizeSeat).filter(Boolean)),
    ],
  }));
});

screeningSchema.index({ "pendingSeatReservations.expiresAt": 1 });

// Checks whether a time range overlaps an existing screening in the same hall.
screeningSchema.statics.hasOverlap = async function (
  hallId,
  startAt,
  endAt,
  excludeScreeningId = null,
) {
  const query = {
    hall: hallId,
    status: { $ne: SCREENING_STATUS.CANCELLED },
    startAt: { $lt: endAt },
    endAt: { $gt: startAt },
  };

  if (excludeScreeningId) {
    query._id = { $ne: excludeScreeningId };
  }

  const overlapping = await this.findOne(query);
  return overlapping;
};

const Screening = mongoose.model("Screening", screeningSchema);

module.exports = Screening;
