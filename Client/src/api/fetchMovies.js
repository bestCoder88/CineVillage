import { request } from "../lib/httpClient";

export async function fetchMovies() {
  return request("/api/movies", { auth: true });
}

export async function fetchMovieById(movieId) {
  return request(`/api/movies/${movieId}`, { auth: true });
}

export async function fetchMovieScreenings(movieId, { includePast = false } = {}) {
  const includePastParam = includePast ? "true" : "false";
  return request(`/api/movies/${movieId}/screenings?includePast=${includePastParam}`, {
    auth: true,
  });
}
