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


## Environment Variables

Create these env files:

1. `Server/.env` (copy from `Server/.env.example`)

```env
PORT=3000
MONGODB_URI=mongodb://127.0.0.1:27017
MONGODB_DB=cinevillage
CLIENT_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
SESSION_SECRET=replace-with-a-long-random-secret
JWT_SECRET=replace-with-a-different-long-random-secret
```

2. `Client/.env`

```env
VITE_API_BASE_URL=http://localhost:3000
```

## Local Development Setup

1. Install Server dependencies:

```bash
cd Server
npm install
```

2. Start MongoDB with Docker Compose:

```bash
docker compose up -d
```

3. (Optional) verify Server setup:

```bash
npm run check
```

4. Seed a default admin user:

```bash
node scripts/seedUser.js
```

5. Start Server app:

```bash
npm run dev
```

6. Install Client dependencies (new terminal):

```bash
cd Client
npm install
```

7. Start Client app:

```bash
npm run dev
```

8. Open:
- Admin EJS Portal: `http://localhost:3000`
- Customer React App: `http://localhost:5173`

## Test Login

- Admin EJS login:
  - Username: `admin`
  - Password: `123456`
  - If missing, run `cd Server && node scripts/seedUser.js`

- Customer React app:
  - You can sign up from `/signup` in the React app, or log in with an existing customer account.
