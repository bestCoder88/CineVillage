import { cinemaDateKey } from "../../lib/date.js";
import { MOVIE_STATUS } from "../../config/constants.js";

// Original US theatrical releases. The demo schedule below is independent.
const films = [
  {
    slug: "frozen",
    title: "Frozen",
    genre: "Animation",
    rating: "PG",
    durationMins: 102,
    releaseDate: "2013-11-27",
    director: "Chris Buck, Jennifer Lee",
    cast: "Kristen Bell, Idina Menzel, Jonathan Groff, Josh Gad",
    description: "When Elsa’s magic freezes Arendelle in the middle of summer, her sister Anna heads into the mountains to find her. An ice seller, a reindeer and a snowman with a fondness for sunshine join the search.",
  },
  {
    slug: "spider-man-brand-new-day",
    title: "Spider-Man: Brand New Day",
    genre: "Action",
    rating: "PG-13",
    durationMins: 145,
    releaseDate: "2026-07-31",
    director: "Destin Daniel Cretton",
    cast: "Tom Holland, Zendaya, Jacob Batalon, Mark Ruffalo",
    description: "New York still knows Spider-Man, but nobody remembers Peter Parker. As Peter throws himself into protecting the city, strange changes in his powers threaten the one part of his life he has left.",
  },
  {
    slug: "avengers-infinity-war",
    title: "Avengers: Infinity War",
    genre: "Action",
    rating: "PG-13",
    durationMins: 149,
    releaseDate: "2018-04-27",
    director: "Anthony Russo, Joe Russo",
    cast: "Robert Downey Jr., Chris Hemsworth, Scarlett Johansson, Josh Brolin",
    description: "Thanos is hunting for six Infinity Stones that could give him power over every living thing. The scattered Avengers must join forces with the Guardians of the Galaxy to keep the last stones out of his hands.",
  },
  {
    slug: "minions-the-rise-of-gru",
    title: "Minions: The Rise of Gru",
    genre: "Comedy",
    rating: "PG",
    durationMins: 87,
    releaseDate: "2022-07-01",
    director: "Kyle Balda",
    cast: "Steve Carell, Pierre Coffin, Michelle Yeoh, Alan Arkin",
    description: "In the 1970s, a young Gru dreams of joining the Vicious 6. When his interview goes spectacularly wrong, Kevin, Stuart, Bob and Otto set out to rescue their tiny boss.",
    comingSoon: true,
  },
  {
    slug: "superman-returns",
    title: "Superman Returns",
    genre: "Sci-Fi",
    rating: "PG-13",
    durationMins: 154,
    releaseDate: "2006-06-28",
    director: "Bryan Singer",
    cast: "Brandon Routh, Kate Bosworth, James Marsden, Frank Langella",
    description: "Superman comes home after five years away to find that Lois Lane and Metropolis have learned to live without him. Then Lex Luthor uncovers a way to turn Kryptonian technology against Earth.",
    comingSoon: true,
  },
];

// Singapore has no daylight saving changes. Anchor every sample day at SGT midnight.
const day = 86400000;
export function sampleMovies() {
  return films.map(({ slug, comingSoon, ...film }, index) => ({
    ...film,
    _id: "demo-" + slug,
    posterUrl: "/posters/" + slug + ".jpg",
    isDemo: true,
    hallNumber: index + 1,
    status: comingSoon ? MOVIE_STATUS.COMING_SOON : MOVIE_STATUS.NOW_SHOWING,
  }));
}

export function sampleShows(movie, now = new Date()) {
  const midnight = Date.parse(cinemaDateKey(now) + "T00:00:00+08:00");
  const firstDay = movie.status === MOVIE_STATUS.COMING_SOON ? midnight + 7 * day : midnight;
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
