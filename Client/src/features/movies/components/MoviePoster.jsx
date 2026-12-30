import { useState } from "react";

export default function MoviePoster({ movie, loading = "eager" }) {
  const [failedUrl, setFailedUrl] = useState(null);
  if (!movie.posterUrl || movie.posterUrl === failedUrl) {
    return <span className="poster-title-fallback" aria-hidden="true">{movie.title}</span>;
  }
  return (
    <img
      src={movie.posterUrl}
      alt=""
      loading={loading}
      onError={() => setFailedUrl(movie.posterUrl)}
    />
  );
}
