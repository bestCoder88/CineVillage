# CineVillage Admin Portal

CineVillage is a server-side rendered cinema operations system for internal staff use. It helps teams manage movies, seat plans, halls, screenings, weekly operating hours, and operational audit logs.

## Project Overview

The system is built with Express + EJS + MongoDB (Mongoose) and follows a layered MVC style:

- Routes define URL endpoints
- Controllers handle HTTP concerns (request parsing, responses, form errors)
- Services implement business rules and domain logic
- Models define database schema and persistence behavior
- Views render server-side pages (EJS)

The product emphasizes data integrity with validations around scheduling conflicts, hall maintenance, operating-hour constraints, seat-layout rules, and safe deletion rules.

## Features

- Authentication
- Login/logout with session-based auth (`express-session` + Mongo session store)
- Protected management pages

- Dashboard
- KPI summary: active movies, screenings today, active/maintenance halls
- Hall operations view (availability windows, next available slot)
- Upcoming screenings list
- Operational alerts (maintenance conflicts, overlapping screenings, outside operating hours, missing assignments)

- Movie Management
- Create, view, edit, delete movies
- Poster upload (JPG/PNG, max 5MB)
- Status lifecycle (`Now Showing`, `Coming Soon`, `Archived`)
- Business rules to prevent archiving or duration changes when future screenings exist

- Hall Management
- Create, view, edit, delete halls
- Assign seat plans to halls
- Toggle maintenance state
- Prevent deletion when screenings exist

- Seat Plan Management
- Visual seat editor with row/seat configuration
- Seat type support (`standard`, `wheelchair`)
- Automatic total seat calculation
- Prevent deletion when seat plan is assigned to halls

- Screening Management
- Create, view, edit, delete screenings
- Conflict detection (no overlapping screenings in the same hall)
- Prevent scheduling in the past
- Prevent scheduling archived movies/new screenings in halls under maintenance
- Enforce screening within configured operating hours
- Filtering by hall/date/tab/search

- Operations Settings
- Weekly operating-hour configuration (Mon-Sun)
- Validation for time format and open/close consistency
- Validation against existing ongoing/future screenings before saving new hours

- Audit Log
- Immutable action history for create/update/archive/delete/cancel operations
- Filter by entity, action, username, and date range

## High-Level Architecture

```text
Browser (EJS-rendered pages + small JS widgets)
        |
        v
Express App (src/app.js)
  - middleware (sessions, parsers, static files)
  - auth guard
  - route modules
        |
        v
Controllers (src/controllers)
  - HTTP orchestration
  - form error handling
        |
        v
Services (src/services)
  - business rules
  - scheduling logic
  - dashboard aggregations
        |
        v
Mongoose Models (src/models)
  - schema constraints
  - hooks/statics
        |
        v
MongoDB
```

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

## Project Structure

```text
src/
  app.js
  server.js
  config/
  controllers/
  db/
  middlewares/
  models/
  routes/
  services/
  utils/
  views/
public/
  css/
  js/
scripts/
  check-setup.js
  seedUser.js
```

## Environment Variables

Create a `.env` file in the project root.

```env
PORT=3000
MONGODB_URI=mongodb://127.0.0.1:27017
MONGODB_DB=cinevillage
SESSION_SECRET=replace-with-a-long-random-secret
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
