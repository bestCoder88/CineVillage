import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { fetchMovieById, fetchMovieScreenings } from "../../../api/fetchMovies";
import { sampleMovies, sampleShows, sampleSeats } from "../demo";
import BookingSeatsPage from "../../screenings/pages/BookingSeatsPage";
import { useAuth } from "../../../hooks/useAuth";
import Loading from "../../../components/ui/Loading";
import ErrorMessage from "../../../components/ui/ErrorMessage";
import {
  cinemaDateKey,
  formatMovieRuntime,
  formatReleaseDate,
  formatShowDay,
  formatShowtime,
} from "../../../lib/date";
import "../styles/movie-detail.css";

function isValidMovieId(value) {
  return /^[a-f\d]{24}$/i.test(String(value || ""));
}

export default function MovieDetail() {
  const { isAuthenticated } = useAuth();
  const [query] = useSearchParams();
  const { id, movieId } = useParams();
  const resolvedMovieId = movieId || id;

  const [movie, setMovie] = useState(null);
  const [screenings, setScreenings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // New State for UI Redesign
  const [selectedDate, setSelectedDate] = useState(null);
  const dateList = useRef(null);

  function scrollDates(direction) {
    const list = dateList.current;
    list?.scrollBy({ left: direction * list.clientWidth * 0.8 });
  }

  useEffect(() => {
    if (resolvedMovieId?.startsWith("demo-")) {
      const film = sampleMovies().find((item) => item._id === resolvedMovieId);
      const shows = film ? sampleShows(film) : [];
      setMovie(film);
      setScreenings(shows);
      setSelectedDate(shows.length ? cinemaDateKey(shows[0].startAt) : null);
      setError(film ? "" : "Movie not found.");
      setLoading(false);
      return;
    }
    if (!isValidMovieId(resolvedMovieId)) {
      setError("Invalid movie id.");
      setLoading(false);
      return;
    }

    let isMounted = true;
    setLoading(true);
    setError("");

    Promise.all([
      fetchMovieById(resolvedMovieId),
      fetchMovieScreenings(resolvedMovieId),
    ])
      .then(([movieResponse, screeningsResponse]) => {
        if (!isMounted) return;
        const movieData = movieResponse?.data || null;
        const screeningsData = screeningsResponse?.data || [];

        setMovie(movieData);
        setScreenings(screeningsData);

        // Auto-select the first date available
        if (screeningsData.length > 0) {
          const firstDate = cinemaDateKey(screeningsData[0].startAt);
          setSelectedDate(firstDate);
        }
      })
      .catch((err) => {
        if (!isMounted) return;
        setError(err?.message || "Failed to load movie details.");
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [resolvedMovieId]);

  // Group screenings by unique dates for the Nav Bar
  const groupedScreenings = useMemo(() => {
    const groups = {};
    screenings.forEach((s) => {
      const dateKey = cinemaDateKey(s.startAt);
      if (!dateKey) {
        return;
      }
      if (!groups[dateKey]) groups[dateKey] = [];
      groups[dateKey].push(s);
    });
    return groups;
  }, [screenings]);

  const availableDates = useMemo(
    () => Object.keys(groupedScreenings).sort(),
    [groupedScreenings],
  );

  const runtime = useMemo(
    () => formatMovieRuntime(movie?.durationMins),
    [movie],
  );
  const releaseDate = useMemo(
    () => formatReleaseDate(movie?.releaseDate || movie?.createdAt),
    [movie],
  );

  if (loading) return <Loading />;
  if (error) return <ErrorMessage message={error} />;
  if (!movie) return <ErrorMessage message="Movie not found." />;

  const preview = movie.isDemo && screenings.find((show) => show.id === query.get("preview"));
  if (preview) {
    return <BookingSeatsPage key={preview.id} preview={sampleSeats(movie, preview)} />;
  }

  return (
    <section className="movie-detail-page">
      {/* Top Section remains untouched as per instructions */}
      <div className="movie-detail-shell">
        <aside className="movie-detail-left">
          <div className="movie-detail-poster">
            {movie.posterUrl ? (
              <img src={movie.posterUrl} alt={movie.title} />
            ) : (
              <div className="movie-detail-poster__fallback">No Poster</div>
            )}
          </div>
          
        </aside>

        <div className="movie-detail-main">
          <h1 className="movie-detail-title">{movie.title}</h1>
          <div className="movie-detail-body">
            <div className="movie-detail-info">
              <section className="movie-detail-row">
                <h2>Director</h2>
                <p>{movie.director || "-"}</p>
              </section>
              <section className="movie-detail-row">
                <h2>Cast</h2>
                <p>{movie.cast || "-"}</p>
              </section>
              <section className="movie-detail-row movie-detail-row--synopsis">
                <h2>Synopsis</h2>
                <p>{movie.description || "-"}</p>
              </section>
            </div>
            <aside className="movie-detail-meta">
              <section className="movie-detail-meta-group">
                <h2>Runtime</h2>
                <p>{runtime}</p>
              </section>
              <section className="movie-detail-meta-group">
                <h2>Release Date</h2>
                <p>{releaseDate}</p>
              </section>
              <div className="movie-detail-tags">
                {movie.genre ? <span>{movie.genre}</span> : null}
                {movie.rating ? <span>{movie.rating}</span> : null}
              </div>
            </aside>
          </div>
        </div>
      </div>

      {/* REDESIGNED SECTION */}
      <section
        id="movie-screenings-section"
        className="movie-showtimes-container"
      >
        <h2>Showtimes (SGT)</h2>
        {movie.isDemo && <p className="demo-note"><strong>Demo</strong>These sample screenings are for seat previews only.</p>}
        <div className="date-nav-wrapper" hidden={!availableDates.length}>
          <button className="nav-arrow" aria-label="Earlier dates" onClick={() => scrollDates(-1)}>‹</button>
          <div className="date-nav-list" ref={dateList}>
            {availableDates.map((dateKey) => {
              const isToday = cinemaDateKey(new Date()) === dateKey;
              const dateLabel = formatShowDay(groupedScreenings[dateKey][0].startAt);

              return (
                <button
                  key={dateKey}
                  aria-pressed={selectedDate === dateKey}
                  className={`date-nav-item ${selectedDate === dateKey ? "is-active" : ""}`}
                  onClick={() => setSelectedDate(dateKey)}
                >
                  <span className="date-nav-label">
                    {isToday ? "TODAY" : dateLabel}
                  </span>
                </button>
              );
            })}
          </div>
          <button className="nav-arrow" aria-label="Later dates" onClick={() => scrollDates(1)}>›</button>
        </div>

        <hr className="showtimes-divider" />

        {/* Screenings Grid */}
        {!selectedDate || groupedScreenings[selectedDate]?.length === 0 ? (
          <p className="movie-detail-screenings__empty">
            No screenings available for this date.
          </p>
        ) : (
          <div className="screenings-grid">
            {groupedScreenings[selectedDate].map((screening) => {
              const startTime = formatShowtime(screening.startAt);
              const endTime = formatShowtime(screening.endAt);

              return (
                <div
                  key={screening.id || screening._id}
                  className="screening-card-v2"
                >
                  <div className="screening-card-v2__content">
                    <h3 className="screening-card-v2__time">
                      {startTime} - {endTime}
                    </h3>
                    <p className="screening-card-v2__hall">
                      {screening.hallName || screening.hall?.name || "Screen"}
                    </p>
                    <p className="screening-card-v2__type">
                      {screening.hall?.hallType || "Standard"} ($
                      {screening.price})
                    </p>
                  </div>

                  <Link
                    to={movie.isDemo ? `?preview=${screening.id}` : `/screenings/${screening.id || screening._id}/seats`}
                    onClick={() => { if (movie.isDemo) window.scrollTo(0, 0); }}
                    className="screening-card-v2__book-btn"
                  >
                    <span>{movie.isDemo ? "Preview seats" : isAuthenticated ? "Book Now" : "Log in to book"}</span>
                    <i className="arrow-icon">{">"}</i>
                  </Link>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </section>
  );
}
