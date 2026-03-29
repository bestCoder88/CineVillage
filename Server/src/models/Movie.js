const mongoose = require("mongoose");
const {
  MOVIE_STATUS,
  MOVIE_GENRES,
  MOVIE_RATINGS,
} = require("../config/constants");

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
      enum: Object.values(MOVIE_GENRES),
    },
    description: {
      type: String,
      required: true,
      trim: true,
    },
    director: {
      type: String,
      required: true,
      trim: true,
    },
    cast: {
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
      enum: Object.values(MOVIE_STATUS),
      default: MOVIE_STATUS.COMING_SOON,
    },
    rating: {
      type: String,
      required: true,
      enum: Object.values(MOVIE_RATINGS),
    },
  },
  {
    timestamps: true,
  },
);

const Movie = mongoose.model("Movie", movieSchema);

module.exports = Movie;
