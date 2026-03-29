import { request } from "../lib/httpClient";

export async function fetchScreeningById(screeningId) {
  return request(`/api/screenings/${screeningId}`, { auth: true });
}

export async function fetchScreeningSeats(screeningId) {
  return request(`/api/screenings/${screeningId}/seats`, { auth: true });
}
