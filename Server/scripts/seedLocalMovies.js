// Run from Server with node scripts/seedLocalMovies.js. Only connects to local MongoDB.
const fs = require("node:fs");
const dotenv = require("dotenv");
const mongoose = require("mongoose");
const Movie = require("../src/models/Movie");
const { validateMovieInput } = require("../src/utils/inputValidators");

const movies = [
  {
    title: "Night Frequency",
    genre: "Thriller",
    rating: "PG13",
    durationMins: 112,
    director: "Rina Tan",
    cast: "Theo Yeo, Amira Lee, Kai Raman",
    description: "A late-night radio host hears her own voice reporting a blackout that hasn’t happened yet. With one hour until the city goes dark, she follows a caller’s clues to an abandoned broadcast tower.",
    posterImage: "/posters/night-frequency.svg",
    status: "Now Showing",
  },
  {
    title: "The Last Ferry",
    genre: "Drama",
    rating: "G",
    durationMins: 98,
    director: "Maya Lim",
    cast: "Ella Fong, Daniel Wee, Nora Chan",
    description: "On the final day of their father’s island ferry service, two estranged siblings retrace his old route. At each stop, a passenger returns something he left behind.",
    posterImage: "/posters/the-last-ferry.svg",
    status: "Coming Soon",
  },
];

async function seed() {
  const config = fs.existsSync(".env") ? dotenv.parse(fs.readFileSync(".env")) : {};
  const uri = process.env.MONGODB_URI || config.MONGODB_URI || "mongodb://localhost:27017";
  if (!/^mongodb:\/\/(localhost|127\.0\.0\.1)(:27017)?\/?$/.test(uri) ||
      (process.env.NODE_ENV || config.NODE_ENV) === "production") {
    throw new Error("Local development only");
  }
  const docs = movies.map((movie) => {
    const { data, errors } = validateMovieInput(movie);
    if (errors.length) throw new Error(errors.join(", "));
    const doc = new Movie(data);
    const error = doc.validateSync();
    if (error) throw error;
    return doc;
  });
  await mongoose.connect("mongodb://127.0.0.1:27017", {
    dbName: process.env.MONGODB_DB || config.MONGODB_DB || "cinevillage",
    directConnection: true,
    autoCreate: false,
    autoIndex: false,
    serverSelectionTimeoutMS: 3000,
  });
  for (const doc of docs) {
    const result = await Movie.updateOne(
      { title: doc.title },
      { $setOnInsert: { ...doc.toObject(), createdAt: new Date(), updatedAt: new Date() } },
      { upsert: true, timestamps: false },
    );
    console.log(result.upsertedCount ? "Added" : "Already present", doc.title);
  }
  console.log("Local catalog size:", await Movie.countDocuments());
}

seed().catch((error) => {
  console.error("Local movie seed failed:", error.name, error.code || "");
  process.exitCode = 1;
}).finally(() => mongoose.disconnect());
