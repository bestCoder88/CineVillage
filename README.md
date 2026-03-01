# CineVillage Admin Portal

CineVillage is a server-side rendered admin portal for cinema management built with Express, EJS, and MongoDB via Mongoose.

## Architecture

- **Rendering:** Server-side rendered EJS templates
- **App setup:** `src/app.js` configures Express middleware, static assets, routes, and error handling
- **Server startup:** `src/server.js` connects to MongoDB, starts the HTTP server, and handles graceful shutdown
- **Database layer:** `src/db/connection.js` manages the Mongoose connection
- **Models:** Mongoose models live in `src/models`
- **Module system:** CommonJS

## Tech Stack

- **Backend:** Express.js
- **Database ODM:** Mongoose
- **Database:** MongoDB
- **Templating Engine:** EJS
- **Development:** Nodemon

## Current Project Scope

The current codebase is an early-stage Express app with:

- a root route at `/`
- shared error handling
- a MongoDB connection layer
- a `User` model
- setup and seed scripts

The repository does not currently include controller or route modules beyond the root route defined in `src/app.js`.

## Getting Started

1. Install dependencies:

```bash
npm install
```

2. Create your environment file:

```bash
cp .env.example .env
```

3. Start MongoDB with Docker:

```bash
docker compose up -d
```

4. Optionally verify your setup:

```bash
npm run check
```

5. Start the app:

```bash
npm run dev
```

Open `http://localhost:3000`

## Environment Variables

```env
PORT=3000
MONGODB_URI=mongodb://127.0.0.1:27017
MONGODB_DB=cinevillage
```

## Useful Commands

```bash
docker compose up -d
docker compose down
npm run check
node scripts/seedUser.js
```
