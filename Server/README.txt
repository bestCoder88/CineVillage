# Viviana Wijaya
# A0300063B


## Additional Features Implemented (Customer App)

# Transaction Limit
- Enforced max seats per transaction (10 seats)

# Booking Experience
- Structured multi-step booking flow (Seat selection -> Payment -> Confirmation)
- Printable booking confirmation / e-ticket page + add to google calendar

# Notifications
- Cancelled-screening notice is shown to affected customers upon login

## Additional Features Implemented (Admin Portal)

# Operations & Monitoring
- Dashboard auto-refreshes every 15 seconds and includes occupancy % and sold-percentage metrics

# Configuration & Security
- Configurable operating day and hour 
- Ticket pricing configurable under operations module
- Audit log module to record all CRUD (Create, Read, Update, Delete) actions.

# Management Tools
- Reusable seat plan configurations that can be assigned to multiple halls
- Prevent deletion when seat plan is assigned to halls
- Refunded transaction (due to cancelled screenings) are reflected in booking module and dashboard


## Database Details

### Core Collections

- `users`
- `username` (unique), `email` (unique), hashed `password`, `role`, `isActive`

- `movies`
- `title` (unique), `durationMins`, `genre`, `description`, `posterImage`, `status`, `rating`

- `seatplans`
- `name` (unique), `seatRows[]`, `totalSeats`, `isAvailable`
- `totalSeats` auto-calculated in model hooks

- `halls`
- `name` (unique), `seatPlan` (ObjectId -> `SeatPlan`), `underMaintenance`

- `screenings`
- `movie` (ObjectId -> `Movie`), `hall` (ObjectId -> `Hall`), `startAt`, `endAt`
- Includes overlap-check static helper (`hasOverlap`)

- `operations`
- Single config document (`key: "default"`) with `weeklyHours[]`

- `auditlogs`
- `timestamp`, `username`, `entityType`, `action`, `summary`, `entityId`

- `customers`
- `username` (unique), `email` (unique), hashed `password`, `phoneNumber`, `isActive`, `lastLoginAt`

- `bookingseats`
- Seat-level booking records for React/API flow
- `screening` (ObjectId -> `Screening`), `customer` (ObjectId -> `Customer`), `seatNumber`, `status`, `price`, contact fields, `createdAt`

## Setup and deployment

See ../README.md for local setup, staff account creation, demo data and Render deployment.
