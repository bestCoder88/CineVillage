import { request } from "../lib/httpClient";

// send to backend via POST request 
export async function createBooking(payload) {
  return request("/api/bookings", {
    method: "POST",
    body: payload,
    auth: true,
  });
}

export async function fetchBookingById(bookingId) {
  return request(`/api/bookings/${bookingId}`, {
    auth: true,
  });
}

export async function fetchMyBookings(tab = "upcoming") {
  const normalizedTab = String(tab || "").trim().toLowerCase() === "completed"
    ? "completed"
    : "upcoming";

  return request(`/api/bookings?tab=${encodeURIComponent(normalizedTab)}`, {
    auth: true,
  });
}
