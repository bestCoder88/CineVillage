const mongoose = require("mongoose");

const movieSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    durationMins: {
      type: Number,
      required: true,
      min: 1,
    },
    genre: {
      type: String,
      required: true,
      enum: ["Action", "Comedy", "Drama", "Horror", "Thriller"],
    },
    description: {
      type: String,
      required: true,
      trim: true,
    },
    posterImage: {
      type: String,
      trim: true,
    },
    status: {
      type: String,
      required: true,
      enum: ["Now Showing", "Coming Soon", "Archived"],
      default: "Coming Soon",
    },
    rating: {
      type: String,
      required: true,
      enum: ["G", "PG13", "NC16"],
    },
  },
  {
    timestamps: true,
  },
);

const Movie = mongoose.model("Movie", movieSchema);

module.exports = Movie;
