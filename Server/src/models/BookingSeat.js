const mongoose = require("mongoose");

const BOOKING_SEAT_STATUS = {
  SOLD: "sold",
  CANCELLED: "cancelled",
};

const bookingSeatSchema = new mongoose.Schema(
  {
    screening: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Screening",
      required: true,
      index: true,
    },
    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Customer",
      required: false,
      index: true,
    },
    seatNumber: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
    },
    status: {
      type: String,
      enum: Object.values(BOOKING_SEAT_STATUS),
      default: BOOKING_SEAT_STATUS.SOLD,
      index: true,
    },
    price: {
      type: Number,
      required: true,
      min: 0,
    },
    contactName: {
      type: String,
      default: "",
      trim: true,
    },
    contactMobile: {
      type: String,
      default: "",
      trim: true,
    },
    contactEmail: {
      type: String,
      default: "",
      trim: true,
      lowercase: true,
    },
  },
  {
    timestamps: true,
  },
);

// Prevent duplicate active seat bookings for the same screening.
bookingSeatSchema.index(
  { screening: 1, seatNumber: 1 },
  {
    unique: true,
    partialFilterExpression: {
      status: {
        $in: [BOOKING_SEAT_STATUS.SOLD],
      },
    },
  },
);

bookingSeatSchema.statics.findSoldSeatNumbersByScreening = async function (
  screeningId,
) {
  const rows = await this.find({
    screening: screeningId,
    status: BOOKING_SEAT_STATUS.SOLD,
  })
    .select("seatNumber -_id")
    .lean();

  return rows.map((row) => String(row.seatNumber || "").toUpperCase());
};

const BookingSeat = mongoose.model("BookingSeat", bookingSeatSchema);

module.exports = {
  BookingSeat,
  BOOKING_SEAT_STATUS,
};
