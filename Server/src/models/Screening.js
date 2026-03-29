const mongoose = require("mongoose");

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
  },
  {
    timestamps: true,
  },
);

// Checks whether a time range overlaps an existing screening in the same hall.
screeningSchema.statics.hasOverlap = async function (
  hallId,
  startAt,
  endAt,
  excludeScreeningId = null,
) {
  const query = {
    hall: hallId,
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
