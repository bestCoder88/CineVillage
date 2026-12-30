import MoviePoster from "./MoviePoster";
import { MOVIE_STATUS } from "../../../config/constants";
import { Link } from "react-router-dom";

export default function MovieCard({ movie }) {
  const isPrebook = movie.status === MOVIE_STATUS.COMING_SOON;

  return (
    <div className="movie-card">
      <Link to={`/movies/${movie._id}/screenings`} className="movie-card__link">
        <div className="movie-card__poster">
          <MoviePoster movie={movie} loading="lazy" />
        </div>
        <div className="movie-card__title">{movie.title}</div>
        <div className="movie-card__meta">
          <span>{movie.genre || "-"}</span>
          <span>{movie.rating || "-"}</span>
          {isPrebook ? <span className="movie-card__badge">Coming soon</span> : null}
        </div>
      </Link>
    </div>
  );
}
