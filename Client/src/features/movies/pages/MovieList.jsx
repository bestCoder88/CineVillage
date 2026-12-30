import { useEffect, useMemo, useRef, useState } from "react";
import { fetchMovies } from "../../../api/fetchMovies";
import MovieCard from "../components/MovieCard";
import Loading from "../../../components/ui/Loading";
import { sampleMovies } from "../demo";
import { MOVIE_STATUS } from "../../../config/constants";
import { useAuth } from "../../../hooks/useAuth";
import "../styles/movie-list.css";

const TABS = [
  { id: "all", label: "All" },
  { id: "now-showing", label: "Now showing" },
  { id: "coming-soon", label: "Coming soon" },
];

function applyTabFilter(movies, selectedTab) {
  if (selectedTab === "now-showing") {
    return movies.filter((movie) => movie.status === MOVIE_STATUS.NOW_SHOWING);
  }

  if (selectedTab === "coming-soon") {
    return movies.filter((movie) => movie.status === MOVIE_STATUS.COMING_SOON);
  }

  return movies;
}

export default function MovieList() {
  const { loginNotice, dismissLoginNotice } = useAuth();
  const [movies, setMovies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [offline, setOffline] = useState(false);
  const [selectedTab, setSelectedTab] = useState("all");
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [selectedGenres, setSelectedGenres] = useState([]);
  const [selectedRatings, setSelectedRatings] = useState([]);
  const filterRef = useRef(null);

  useEffect(() => {
    let isMounted = true;
    // Render can take a while to wake up. Show a preview while the request continues.
    function showPreview() {
      setMovies(sampleMovies());
      setLoading(false);
    }
    const timer = setTimeout(showPreview, 1200);
    fetchMovies()
      .then(({ data }) => {
        if (!isMounted) return;
        if (!Array.isArray(data)) throw new Error("Invalid catalog response");
        if (!data.length) return showPreview();
        setMovies(data);
        setSelectedGenres([]);
        setSelectedRatings([]);
        setLoading(false);
      })
      .catch(() => {
        if (!isMounted) return;
        setOffline(true);
        showPreview();
      })
      .finally(() => clearTimeout(timer));
    return () => {
      isMounted = false;
      clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    function handleClickOutside(event) {
      if (!filterRef.current) {
        return;
      }

      if (!filterRef.current.contains(event.target)) {
        setIsFilterOpen(false);
      }
    }

    function handleEscape(event) {
      if (event.key === "Escape") {
        setIsFilterOpen(false);
      }
    }

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  const genreOptions = useMemo(() => {
    return [...new Set(movies.map((movie) => movie.genre).filter(Boolean))].sort();
  }, [movies]);

  const ratingOptions = useMemo(() => {
    return [...new Set(movies.map((movie) => movie.rating).filter(Boolean))].sort();
  }, [movies]);

  const filteredMovies = useMemo(() => {
    const byTab = applyTabFilter(movies, selectedTab);

    return byTab.filter((movie) => {
      const genrePass =
        selectedGenres.length === 0 || selectedGenres.includes(movie.genre);
      const ratingPass =
        selectedRatings.length === 0 || selectedRatings.includes(movie.rating);
      return genrePass && ratingPass;
    });
  }, [movies, selectedTab, selectedGenres, selectedRatings]);

  function toggleValue(setter, currentValues, value) {
    if (currentValues.includes(value)) {
      setter(currentValues.filter((item) => item !== value));
      return;
    }
    setter([...currentValues, value]);
  }

  if (loading) return <Loading />;
  if (!movies.length) return <div className="empty">No movies found.</div>;

  return (
    <div className="movie-list-page">
      {loginNotice?.message ? (
        <div className="notice-overlay" role="dialog" aria-modal="true">
          <div className="notice-card">
            <p className="notice-kicker">Important Notice</p>
            <h2 className="notice-title">
              {loginNotice.title || "Screening Cancelled"}
            </h2>
            <p className="notice-body">{loginNotice.message}</p>
            <button
              type="button"
              className="notice-action"
              onClick={dismissLoginNotice}
            >
              I Understand
            </button>
          </div>
        </div>
      ) : null}

      <header className="movie-list-header">
        <h1 className="movie-list-title">Movies</h1>
        {movies[0]?.isDemo && (
          <p className="demo-note">
            <strong>Demo catalog</strong>
            {offline ? "Live listings are unavailable. " : ""}
            Explore sample showtimes and try selecting seats. No tickets will be booked.
          </p>
        )}
      </header>

      <div className="movie-list-toolbar">
        <nav className="movie-tabs" aria-label="Movie categories">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              className={`movie-tab ${selectedTab === tab.id ? "is-active" : ""}`}
              aria-pressed={selectedTab === tab.id}
              onClick={() => setSelectedTab(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </nav>

        <div className="movie-filter" ref={filterRef}>
          <button
            type="button"
            className="movie-filter__trigger"
            onClick={() => setIsFilterOpen((open) => !open)}
            aria-expanded={isFilterOpen}
            aria-haspopup="dialog"
          >
            <span className="movie-filter__icon" aria-hidden>
              <svg width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" fill="none"><path d="M2 7h5m4 0h11M2 17h11m4 0h5"/><circle cx="9" cy="7" r="2"/><circle cx="15" cy="17" r="2"/></svg>
            </span>
            Filters
          </button>

          {isFilterOpen ? (
            <section className="movie-filter__panel" role="dialog" aria-label="Filter movies">
              <div className="movie-filter__group">
                <p>Genre</p>
                {genreOptions.map((genre) => (
                  <label key={genre} className="movie-filter__check">
                    <input
                      type="checkbox"
                      checked={selectedGenres.includes(genre)}
                      onChange={() =>
                        toggleValue(setSelectedGenres, selectedGenres, genre)
                      }
                    />
                    <span>{genre}</span>
                  </label>
                ))}
              </div>

              <div className="movie-filter__group">
                <p>Rating</p>
                {ratingOptions.map((rating) => (
                  <label key={rating} className="movie-filter__check">
                    <input
                      type="checkbox"
                      checked={selectedRatings.includes(rating)}
                      onChange={() =>
                        toggleValue(setSelectedRatings, selectedRatings, rating)
                      }
                    />
                    <span>{rating}</span>
                  </label>
                ))}
              </div>

              <button
                type="button"
                className="movie-filter__clear"
                onClick={() => {
                  setSelectedGenres([]);
                  setSelectedRatings([]);
                }}
              >
                Clear filters
              </button>
            </section>
          ) : null}
        </div>
      </div>

      <div className="movie-list-grid">
        {filteredMovies.map((movie) => (
          <MovieCard key={movie._id} movie={movie} />
        ))}
      </div>

      {!filteredMovies.length ? (
        <p className="empty">No movies matched your selected filters.</p>
      ) : null}
    </div>
  );
}
