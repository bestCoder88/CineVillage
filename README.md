# CineVillage

CineVillage is a cinema management and customer booking system. It includes an admin portal for cinema staff and a React customer app for browsing movies, selecting seats, and managing bookings.

## Features

- Admin dashboard for cinema operations and monitoring
- Movie, hall, screening, booking, and seat plan management
- Reusable seat plan configurations for halls
- Screening conflict and seat availability checks
- Customer registration and login
- Movie browsing and screening selection
- Multi-step booking flow: seat selection, payment, and confirmation
- Booking history and printable e-ticket confirmation
- Cancelled-screening notices for affected customers
- Audit logs for admin CRUD actions

## Tech Stack

- Frontend: React, Vite, React Router
- Backend: Node.js, Express, EJS
- Database: MongoDB, Mongoose
- Auth: Express sessions for admin users, JWT for customer API access
- Tooling: Docker Compose for local MongoDB

## Project Structure

```text
CineVillage/
├── Client/   # React customer app
└── Server/   # Express admin portal, API, database models, and services
```

## Prerequisites

- Node.js
- npm
- Docker and Docker Compose

## Environment Variables

Create `Server/.env` from `Server/.env.example`:

```env
PORT=3000
MONGODB_URI=mongodb://127.0.0.1:27017
MONGODB_DB=cinevillage
CLIENT_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
SESSION_SECRET=replace-with-a-long-random-secret
JWT_SECRET=replace-with-a-different-long-random-secret
```

Create `Client/.env`:

```env
VITE_API_BASE_URL=http://localhost:3000
```

## Local Setup

Install and start the backend:

```bash
cd Server
npm install
docker compose up -d
npm run check
node scripts/seedUser.js
npm run dev
```

In a second terminal, install and start the frontend:

```bash
cd Client
npm install
npm run dev
```

Open the apps:

- Admin portal: `http://localhost:3000`
- Customer app: `http://localhost:5173`

## Test Login

Admin portal:

```text
Username: admin
Password: 123456
```

If the admin user does not exist, run:

```bash
cd Server
node scripts/seedUser.js
```

For the customer app, create a customer account from `/signup`.

## Useful Commands

Backend:

```bash
cd Server
npm run dev
npm start
npm run check
npm run migrate:booking-seats
```

Frontend:

```bash
cd Client
npm run dev
npm run build
npm run preview
```

## API

The customer-facing API is served under `/api`. See [Server/API_OVERVIEW.md](Server/API_OVERVIEW.md) for endpoint details.

## Notes

- MongoDB runs locally on port `27017` through `Server/docker-compose.yml`.
- The backend must be running before the customer app can load movies, screenings, seats, and bookings.
- Keep `.env` files out of version control because they contain secrets.
