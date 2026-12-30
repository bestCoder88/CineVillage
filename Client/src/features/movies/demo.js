import { cinemaDateKey } from "../../lib/date.js";
import { MOVIE_STATUS } from "../../config/constants.js";

const films = [
  {
    slug: "night-frequency", title: "Night Frequency", genre: "Thriller", rating: "PG13",
    durationMins: 112, director: "Rina Tan", cast: "Theo Yeo, Amira Lee, Kai Raman",
    description: "A late-night radio host hears her own voice reporting a blackout that hasn’t happened yet. With one hour until the city goes dark, she follows a caller’s clues to an abandoned broadcast tower.",
  },
  {
    slug: "the-last-ferry", title: "The Last Ferry", genre: "Drama", rating: "G",
    durationMins: 98, director: "Maya Lim", cast: "Ella Fong, Daniel Wee, Nora Chan",
    description: "On the final day of their father’s island ferry service, two estranged siblings retrace his old route. At each stop, a passenger returns something he left behind.",
  },
  {
    slug: "apex-run", title: "Apex Run", genre: "Action", rating: "PG13",
    durationMins: 124, director: "Ash Menon", cast: "Lena Ho, Ravi Tan, Idris Teo",
    description: "After a landslide cuts off a mountain village, a former rally driver and her teenage navigator have one tank of fuel to get a field medic over the pass before sundown.",
  },
  {
    slug: "peach-season", title: "Peach Season", genre: "Comedy", rating: "G",
    durationMins: 94, director: "Ivy Soh", cast: "June Wong, Ava Low, Ren Cho",
    description: "A pastry chef accidentally promises the same orchard to two rival wedding parties. With both families on the way, she has until Saturday to turn one celebration into two.",
    comingSoon: true,
  },
  {
    slug: "orbital-tide", title: "Orbital Tide", genre: "Sci-Fi", rating: "PG13",
    durationMins: 116, director: "Saira Chen", cast: "Ari Koh, Neil Ansari, Ruth Goh",
    description: "A deep-space cartographer discovers an ocean suspended above a distant moon. Each tide reveals another piece of a ship that vanished with her sister twenty years ago.",
    comingSoon: true,
  },
];

// Singapore has no daylight saving changes. Anchor every sample day at SGT midnight.
const day = 86400000;
export function sampleMovies(now = new Date()) {
  const midnight = Date.parse(cinemaDateKey(now) + "T00:00:00+08:00");
  return films.map(({ slug, comingSoon, ...film }, index) => ({
    ...film,
    _id: "demo-" + slug,
    posterUrl: "/posters/" + slug + ".svg",
    isDemo: true,
    hallNumber: index + 1,
    status: comingSoon ? MOVIE_STATUS.COMING_SOON : MOVIE_STATUS.NOW_SHOWING,
    releaseDate: new Date(midnight + (comingSoon ? 7 : -7) * day).toISOString(),
  }));
}

export function sampleShows(movie, now = new Date()) {
  const midnight = Date.parse(cinemaDateKey(now) + "T00:00:00+08:00");
  const firstDay = Math.max(midnight, Date.parse(movie.releaseDate));
  const premium = movie.hallNumber % 2 === 0;
  const shows = [];
  for (let offset = 0; offset < 4; offset++) {
    for (const hour of [11, 15, 19]) {
      const start = firstDay + offset * day + hour * 3600000;
      if (start <= now.getTime()) continue;
      shows.push({
        id: movie._id + "-" + start,
        startAt: new Date(start).toISOString(),
        endAt: new Date(start + movie.durationMins * 60000).toISOString(),
        hall: { name: "Hall " + movie.hallNumber, hallType: premium ? "Premium" : "Standard" },
        price: premium ? 16 : 12,
      });
    }
  }
  return shows;
}

export function sampleSeats(movie, show) {
  const rows = ["A", "B", "C", "D", "E"];
  const seatsPerRow = 8;
  const taken = new Set(["A3", "B5", "B6", "D2", "D3", "D4"]);
  return {
    screening: { ...show, movie, startTime: show.startAt },
    seatLayout: { rows, seatsPerRow },
    seats: rows.flatMap((row) => Array.from({ length: seatsPerRow }, (_, index) => {
      const seatNumber = row + (index + 1);
      return {
        seatNumber,
        status: taken.has(seatNumber) ? "sold" : "available",
        seatType: row === "E" && index < 2 ? "wheelchair" : "standard",
      };
    })),
  };
}
