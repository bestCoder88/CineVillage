const mongoose = require("mongoose");
const { DEFAULT_HOURS } = require("../config/constants");

const dayHoursSchema = new mongoose.Schema(
  {
    dayOfWeek: {
      type: Number,
      required: true,
      min: 0,
      max: 6,
    },
    isClosed: {
      type: Boolean,
      default: false,
    },
    openTime: {
      type: String,
      required: true,
      default: DEFAULT_HOURS.OPEN_TIME,
    },
    closeTime: {
      type: String,
      required: true,
      default: DEFAULT_HOURS.CLOSE_TIME,
    },
  },
  { _id: false },
);

const operationSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      default: "default",
    },
    weeklyHours: {
      type: [dayHoursSchema],
      default: [],
    },
    ticketPricing: {
      standard: {
        type: Number,
        required: true,
        min: 0,
        default: 10,
      },
      imax: {
        type: Number,
        required: true,
        min: 0,
        default: 15,
      },
      premium: {
        type: Number,
        required: true,
        min: 0,
        default: 20,
      },
    },
  },
  {
    timestamps: true,
  },
);

const Operation = mongoose.model("Operation", operationSchema);

module.exports = Operation;
