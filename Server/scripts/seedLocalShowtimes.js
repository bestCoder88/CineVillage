require("../src/config/cinemaTime");
// Run from Server with node scripts/seedLocalShowtimes.js.
// Top up each sample movie to two upcoming screenings in the local VIP hall.
const fs = require("node:fs");
const mongoose = require("mongoose");
const dotenv = require("dotenv");
const Movie = require("../src/models/Movie");
const Hall = require("../src/models/Hall");
const SeatPlan = require("../src/models/SeatPlan");
const Screening = require("../src/models/Screening");
const { validateScreeningSchedule, getScreeningsWithFilters } = require("../src/services/screeningService");

const titles = ["BATMAN", "Night Frequency", "The Last Ferry"];
const hours = [12, 15, 19];

async function seed() {
  const config = fs.existsSync(".env") ? dotenv.parse(fs.readFileSync(".env")) : {};
  const uri = process.env.MONGODB_URI || config.MONGODB_URI || "mongodb://localhost:27017";
  if (!/^mongodb:\/\/(localhost|127\.0\.0\.1)(:27017)?\/?$/.test(uri) ||
      (process.env.NODE_ENV || config.NODE_ENV) === "production") {
    throw new Error("Local development only");
  }
  await mongoose.connect("mongodb://127.0.0.1:27017", {
    dbName: process.env.MONGODB_DB || config.MONGODB_DB || "cinevillage",
    directConnection: true,
    autoCreate: false,
    autoIndex: false,
    serverSelectionTimeoutMS: 3000,
  });

  const hall = await Hall.findOne({ name: "VIP", underMaintenance: { $ne: true } });
  if (!hall || !await SeatPlan.exists({ _id: hall.seatPlan, totalSeats: { $gt: 0 } })) {
    throw new Error("An available VIP hall with seats is required");
  }
  const now = new Date();
  const planned = [];
  const movies = await Movie.find({ title: { $in: titles } });
  if (movies.length !== titles.length) throw new Error("Missing sample movie");

  for (const [index, title] of titles.entries()) {
    const movie = movies.find((item) => item.title === title);
    const existing = await Screening.countDocuments({
      movie: movie._id, status: "scheduled", startAt: { $gt: now },
    });
    let needed = 2 - existing;
    for (let day = 1; day <= 14 && needed > 0; day++) {
      const startAt = new Date(now);
      startAt.setDate(now.getDate() + day);
      startAt.setHours(hours[(index + day - 1) % hours.length], 0, 0, 0);
      const { errors, endDate } = await validateScreeningSchedule({
        movieId: movie._id, hallId: hall._id, startAt,
      });
      if (errors.length || planned.some((s) => s.startAt < endDate && s.endAt > startAt)) continue;
      planned.push({ movie: movie._id, hall: hall._id, startAt, endAt: endDate });
      needed--;
    }
    if (needed > 0) throw new Error("No suitable showtime found");
  }

  for (const show of planned) {
    if (await Screening.hasOverlap(show.hall, show.startAt, show.endAt)) {
      throw new Error("Schedule changed during seeding");
    }
    await Screening.create(show);
  }
  console.log("Added", planned.length, "local screenings");
  for (const movie of movies) {
    const { screenings } = await getScreeningsWithFilters({
      movieId: movie._id, tab: "upcoming", includeCancelled: false, now,
    });
    if (screenings.length < 2) throw new Error("Missing upcoming screening");
    for (const show of screenings) {
      console.log(movie.title, show.hall.name, show.startAt.toString(), show.endAt.toTimeString());
    }
  }
}

seed().catch((error) => {
  console.error("Local showtime seed failed:", error.name, error.code || "");
  process.exitCode = 1;
}).finally(() => mongoose.disconnect());
