const mongoose = require("mongoose");
const { SEAT_TYPES } = require("../config/constants");

function calculateTotalSeats(seatRows = []) {
  return seatRows.reduce((sum, row) => sum + row.seats.length, 0);
}

const seatSchema = new mongoose.Schema(
  {
    number: {
      type: Number,
      required: true,
    },
    type: {
      type: String,
      enum: Object.values(SEAT_TYPES),
      default: SEAT_TYPES.STANDARD,
    },
  },
  { _id: false },
);

const seatRowSchema = new mongoose.Schema(
  {
    row: {
      type: String,
      required: true,
      trim: true,
    },
    seats: [seatSchema],
  },
  { _id: false },
);

const seatPlanSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    seatRows: [seatRowSchema],
    totalSeats: {
      type: Number,
      default: 0,
    },
    isAvailable: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  },
);

seatPlanSchema.pre("save", function () {
  this.totalSeats = calculateTotalSeats(this.seatRows);
});

seatPlanSchema.pre("findOneAndUpdate", function () {
  const update = this.getUpdate() || {};
  const nextSeatRows = update.seatRows || (update.$set && update.$set.seatRows);

  if (!nextSeatRows) {
    return;
  }

  const totalSeats = calculateTotalSeats(nextSeatRows);

  if (update.$set) {
    update.$set.totalSeats = totalSeats;
  } else {
    update.totalSeats = totalSeats;
  }

  this.setUpdate(update);
});

const SeatPlan = mongoose.model("SeatPlan", seatPlanSchema);

module.exports = SeatPlan;
