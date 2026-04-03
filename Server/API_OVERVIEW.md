# CineVillage API Overview

Base path: `/api`

## Authentication

- Protected endpoints require JWT Bearer token in header:
  `Authorization: Bearer <token>`

## Public Endpoints

- `POST /api/customers`
  Register a new customer account.

- `POST /api/auth/tokens`
  Login with customer credentials and return access token.

## Protected Endpoints

- `DELETE /api/auth/tokens/current`
  Logout current token/session.

- `DELETE /api/customers/me`
  Delete the currently authenticated customer account.

- `GET /api/health`
  Authenticated API health/status check.

- `GET /api/movies`
  Get movie list for customer browsing.

- `GET /api/movies/:id`
  Get details of one movie.

- `GET /api/movies/:id/screenings`
  Get screenings for a specific movie.

- `GET /api/screenings/:id`
  Get details of one screening (includes ticket price).

- `GET /api/screenings/:id/seats`
  Get latest screening seat layout and sold/available seat statuses.

- `POST /api/bookings`
  Create a booking (sell one or more seats) for a screening.

- `GET /api/bookings`
  Get booking history list for the logged-in customer.

- `GET /api/bookings/:id`
  Get booking details (grouped seats) for one booking owned by logged-in customer.

## Notes
- All endpoints return JSON via shared API helpers in `src/utils/apiResponse.js`.

## API Error Handling

- Standard error response format:
  `{ success: false, error: { code, message, details? } }`
- Validation errors return `400 VALIDATION_ERROR` with clear field-level messages.
- Authentication failures return `401 UNAUTHORIZED` (missing/invalid/expired Bearer token).
- Missing resources return `404 NOT_FOUND`.
- Concurrency conflict on seat booking returns `409 SEAT_CONFLICT` (seat already taken).
- Cancelled screening booking attempts return `409 SCREENING_CANCELLED`.
- Invalid API route returns `404 NOT_FOUND`.

## Graceful Handling In App

- Frontend shows friendly messages for API failures instead of crashing the page.
- Checkout revalidates seats and shows clear conflict text (for example: seat already taken).
- Booking pages display loading/empty/error states for failed or invalid requests.
