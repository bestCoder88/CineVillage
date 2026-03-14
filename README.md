# Viviana Wijaya
# A0300063B

# CineVillage Admin Portal
## Additional Features Implemented

# Operations Settings
- Operating hour and day configuration
- Protection against configuration changes that would conflict with existing screenings

# Audit Log
- Immutable action history for CRUD operations
- Records the user, entity type (hall/movie/etc), action performed, and timestamp

# Dashboard
- Hall operations view (availability windows, next available slot)
- Upcoming screenings list
- Operational alerts (maintenance conflicts, overlapping screenings, outside operating hours, missing assignments)

# Movie Management
- Lifecycle controls for movies (active, archived)
- Prevent deletion or archival when future screenings exist
- Prevent duration changes that would invalidate scheduled screenings

# Hall Management
- Hall configuration including seating layout and maintenance status
- Automatic safeguards preventing scheduling in halls under maintenance
- Prevent deletion when screenings exist

# Seat Plan Management
- Reusable seat plan configurations that can be assigned to multiple halls
- Prevent deletion when seat plan is assigned to halls

# Screening Management
- Conflict detection (no overlapping screenings in the same hall)
- Prevent scheduling in the past
- Prevent scheduling archived movies/new screenings in halls under maintenance
- Enforce screening within configured operating hours



### Main Runtime Flow

1. `src/server.js` loads config and connects to MongoDB.
2. `src/app.js` configures middleware and mounts routes.
3. Incoming requests are authenticated (except login routes).
4. Controllers call services/models, then render EJS views.
5. Sessions are persisted in MongoDB via `connect-mongo`.

## Tech Stack

- Node.js (CommonJS)
- Express 5
- EJS templates
- MongoDB + Mongoose
- Session auth: `express-session`, `connect-mongo`
- File upload: `multer`
- Password hashing: `bcrypt`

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

### Relationship Summary

- One `SeatPlan` can be assigned to many `Halls`
- One `Movie` can have many `Screenings`
- One `Hall` can have many `Screenings`
- `Operations` is a singleton-style config document
- Business logic prevents deleting entities when references are still in active use

## Environment Variables

Create a `.env` file in the project root.

```env
PORT=3000
MONGODB_URI=mongodb://127.0.0.1:27017
MONGODB_DB=cinevillage
SESSION_SECRET=replace-with-a-random-secret
```

## Local Development Setup

1. Install dependencies:

```bash
npm install
```

2. Start MongoDB with Docker Compose:

```bash
docker compose up -d
```

3. (Optional) verify setup:

```bash
npm run check
```

4. Seed a default admin user:

```bash
node scripts/seedUser.js
```

5. Start the app:

```bash
npm run dev
```

6. Open:

`http://localhost:3000`

## Test Login (No Sign-Up Flow)

- The system does not include user registration/sign-up.
- Use the seeded admin account for testing:
  - Username: `admin`
  - Password: `123456`
- If the account does not exist yet, run:

```bash
node scripts/seedUser.js
```
