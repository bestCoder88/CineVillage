# CineVillage

CineVillage is a full-stack cinema booking app. Guests can browse films and compare showtimes. Customers sign in to choose seats, complete a simulated checkout, and print their tickets. Cinema staff manage the same schedule and inventory through a separate admin portal.

[Customer app](https://cinevillage-2p9b.onrender.com) · [Staff sign-in](https://cinevillage-api.onrender.com/login) · [API reference](Server/API_OVERVIEW.md)

**Demo scope** — Checkout records bookings without charging a payment method. All cinema schedules use Singapore time (SGT, UTC+8). The free Render backend may take a moment to wake up.

The [portfolio demo](https://cinevillage-2p9b.onrender.com/movies) shows five films with simulated schedules when the live catalog is empty, slow to respond, or unavailable. Visitors can explore upcoming Singapore showtimes and preview seat selection without an account. Sample seats never reach checkout or write to MongoDB. Live listings replace the preview when available.

## How it works

| Component | Technology | Responsibility |
| --- | --- | --- |
| [Customer app](Client/src) | React, React Router, Vite | Movie filters, showtimes, seat selection, checkout, booking history |
| [API](Server/src/routes/api) | Node.js, Express | Public movie catalog and authenticated customer requests |
| [Staff portal](Server/src/views) | Express, EJS | Movies, seat plans, halls, scheduling, pricing, cancellations and audit logs |
| [Data layer](Server/src/models) | Mongoose, MongoDB | Customers, staff accounts, screenings and individual seat sales |

The customer app sends JSON requests to the API. Customers authenticate with bearer tokens. Staff use server-side sessions and CSRF-protected forms. The booking service checks availability at submission and uses a temporary seat hold and a unique index to prevent duplicate sales.

## Run locally

Use Node.js 22.12 or later, npm, and Docker Compose or a local MongoDB instance. Start each terminal at the repository root. Use a separate development database.

### 1. Prepare the backend

```sh
cd Server
npm ci
cp -n .env.example .env
docker compose up -d
```

Skip the Docker command if MongoDB is already running locally. In the private server configuration, select your local database and replace both signing placeholders with independent, randomly generated secrets. Keep credentials out of Git and the browser build. Check that your shell has no production database overrides.

Once MongoDB is ready, run the following from `Server/`.

```sh
npm run dev
```

### 2. Start the customer app

In a second terminal, run the following.

```sh
cd Client
npm ci
npm run dev
```

Open [the customer app](http://localhost:5173). The development client uses the [local backend](http://localhost:3000) by default. Choose **Continue as guest** to browse, or [register a customer account](http://localhost:5173/signup) to book.

### 3. Set up a local demo

A new database has no movies or staff accounts. From a third terminal, run the following.

```sh
cd Server
node scripts/seedUser.js
node scripts/seedLocalMovies.js
```

1. Choose a local manager username, email and password when prompted. The script leaves existing accounts unchanged.
2. Sign in to the [local staff portal](http://localhost:3000/login). Review operating hours and ticket prices under **Operations**.
3. Create a seat plan, then assign it to an available hall named `VIP`.
4. The sample movie script adds *Night Frequency* and *The Last Ferry*. Add a movie titled `BATMAN` in **Movies** if it is missing. The sample schedule expects all three titles.
5. From `Server/`, run `node scripts/seedLocalShowtimes.js` to bring each film up to two future screenings. Alternatively, create your own screenings in the staff portal.

The seed scripts are for local development only. They do not run during deployment.

## Check a release

- Run `npm run build` in `Client/` to generate the static site in `dist/`.
- Open a movie as a guest, choose a showtime and confirm that login returns you to seat selection.
- Use a local test account to book a seat. Verify that it appears in **My bookings** and is unavailable to another customer.
- Confirm that the staff schedule and the customer ticket show the same Singapore time.

## Deploy on Render

Deploy both services from `main`. Use MongoDB Atlas for the hosted database.

| Service | Root | Build command | Publish or start |
| --- | --- | --- | --- |
| Static site | `Client` | `npm ci && npm run build` | Publish `dist` |
| Web service | `Server` | `npm ci` | `npm start` |

Set the public API origin before building the frontend. Configure a rewrite from `/*` to `/index.html` so direct links work. On the backend, allow the exact frontend origin and configure the database and signing secrets privately. Use durable HTTPS poster URLs for hosted movies because uploaded files on the free web service are temporary.

A read-only deployment check is [the public movie catalog](https://cinevillage-api.onrender.com/api/movies). It should return JSON even when the catalog is empty. Local movies, staff accounts and showtimes stay in the local database.
