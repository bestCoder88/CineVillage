# CineVillage API Overview

Base path: `/api`

## Public Endpoints

- `POST /api/customers` - Creates a new customer account.✅
- `POST /api/auth/tokens` - Logs in customer and returns JWT access token.✅

## Protected Endpoints (Bearer Token Required)

- `DELETE /api/auth/tokens/current` - Logout acknowledgement endpoint (client should delete token locally).
- `GET /api/health` - Quick API health check for authenticated clients.

- `GET /api/movies` - Returns movie list for customer browsing. ✅
- `GET /api/movies/:id` - Returns details for one movie. ✅
- `GET /api/movies/:id/screenings` - Returns screenings for a specific movie. ✅

- `GET /api/screenings` - Returns screening list (filterable in future).
- `GET /api/screenings/:id` - Returns details for one screening.
- `GET /api/screenings/:id/seats` - Returns seat map/status for a screening.  ✅

- `POST /api/bookings` - Creates a booking for selected screening seats.
- `GET /api/bookings/:id` - Returns details of one booking.
- `PATCH /api/bookings/:id` - Updates booking state (for example cancel booking).

- `GET /api/customers/me/bookings` - Returns booking history for the logged-in customer.

## Notes

- API auth uses JWT Bearer tokens (`Authorization: Bearer <token>`).
- Current API handlers are scaffolded/stubbed for several routes and will be implemented incrementally.
- Error and success responses follow shared API response helpers in `src/utils/apiResponse.js`.
