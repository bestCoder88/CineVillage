const mongoose = require("mongoose");

const hallSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    hallType: {
      type: String,
      required: true,
      enum: ["Standard", "IMAX", "Premium"],
      default: "Standard",
    },
    seatPlan: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "SeatPlan",
      required: true,
    },
    underMaintenance: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  },
);

const Hall = mongoose.model("Hall", hallSchema);

module.exports = Hall;
