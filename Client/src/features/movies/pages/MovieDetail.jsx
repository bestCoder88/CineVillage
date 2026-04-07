import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { fetchMovieById, fetchMovieScreenings } from "../../../api/fetchMovies";
import Loading from "../../../components/ui/Loading";
import ErrorMessage from "../../../components/ui/ErrorMessage";
import { formatMovieRuntime, formatReleaseDate } from "../../../lib/date"; // Removed formatDateTime as we'll use custom formatting
import "../styles/movie-detail.css";

function isValidMovieId(value) {
  return /^[a-f\d]{24}$/i.test(String(value || ""));
}

function toDateKey(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "";
  }

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function parseDateKey(dateKey) {
  const [year, month, day] = String(dateKey || "").split("-");
  const parsed = new Date(Number(year), Number(month) - 1, Number(day));
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }
  return parsed;
}

export default function MovieDetail() {
  const { id, movieId } = useParams();
  const resolvedMovieId = movieId || id;

  const [movie, setMovie] = useState(null);
  const [screenings, setScreenings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // New State for UI Redesign
  const [selectedDate, setSelectedDate] = useState(null);

  useEffect(() => {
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
          const firstDate = toDateKey(screeningsData[0].startAt);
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
      const dateKey = toDateKey(s.startAt);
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
        {/* Date Navigation Bar */}
        <div className="date-nav-wrapper">
          <button className="nav-arrow prev">{"<"}</button>
          <div className="date-nav-list">
            {availableDates.map((dateKey) => {
              const dateObj = parseDateKey(dateKey);
              const todayKey = toDateKey(new Date());
              const isToday = todayKey === dateKey;
              const dateLabel = dateObj
                ? dateObj.toLocaleDateString("en-GB", {
                    weekday: "short",
                    day: "numeric",
                    month: "short",
                  })
                : dateKey;

              return (
                <button
                  key={dateKey}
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
          <button className="nav-arrow next">{">"}</button>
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
              const startTime = new Date(screening.startAt).toLocaleTimeString(
                [],
                { hour: "2-digit", minute: "2-digit", hour12: false },
              );
              const endTime = new Date(screening.endAt).toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
                hour12: false,
              });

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
                    to={`/screenings/${screening.id || screening._id}/seats`}
                    className="screening-card-v2__book-btn"
                  >
                    <span>Book Now</span>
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
