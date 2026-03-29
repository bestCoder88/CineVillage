import { MOVIE_STATUS } from "../../../config/constants";
import { Link } from "react-router-dom";

export default function MovieCard({ movie }) {
  const hasPoster = Boolean(movie.posterUrl);
  const isPrebook = movie.status === MOVIE_STATUS.COMING_SOON;

  return (
    <div className="movie-card">
      <Link to={`/movies/${movie._id}/screenings`} className="movie-card__link">
        <div className="movie-card__poster">
          {hasPoster ? (
            <img src={movie.posterUrl} alt={movie.title} loading="lazy" />
          ) : (
            <div className="movie-card__poster-fallback">No Poster</div>
          )}
         
          <span className="movie-card__bookmark" aria-hidden>
            ⌂
          </span>
          {isPrebook ? <span className="movie-card__badge">Pre-book now</span> : null}
        </div>
        <div className="movie-card__title">{movie.title}</div>
        <div className="movie-card__meta">
          <span>{movie.genre || "-"}</span>
          <span>{movie.rating || "-"}</span>
        </div>
      </Link>
    </div>
  );
}
