# CineVillage - Project Structure & Setup Guide

## Architecture Overview

**Type:** Server-side rendered Express application  
**Rendering:** EJS templates  
**Database Access:** MongoDB through Mongoose  
**Module System:** CommonJS

### Current Runtime Flow

1. `src/server.js` loads environment config and starts the server
2. `src/server.js` connects to MongoDB through `src/db/connection.js`
3. `src/app.js` configures middleware, static files, routes, and error handling
4. Express renders EJS views from `src/views`

## Project Structure

```text
/CineVillage
├── src/
│   ├── app.js                     # Express app configuration
│   ├── server.js                  # Server startup and graceful shutdown
│   ├── config/
│   │   └── env.js                 # Environment variable loading
│   ├── db/
│   │   └── connection.js          # Mongoose connection lifecycle
│   ├── models/
│   │   └── User.js                # Mongoose user model
│   └── views/
│       ├── index.ejs              # Current root page
│       ├── layout.ejs             # Shared layout template
│       ├── home.ejs               # Dashboard-style page content
│       ├── error.ejs              # Error page partial
│       └── admin/
│           └── dashboard.ejs      # Admin dashboard placeholder
├── public/
│   └── css/
│       └── style.css              # Global styles
├── scripts/
│   ├── check-setup.js             # Local setup verification script
│   └── seedUser.js                # Seed default admin user
├── docker-compose.yml             # Local MongoDB service
├── .env.example                   # Example environment file
├── package.json
├── package-lock.json
├── README.md
└── PROJECT_STRUCTURE.md
```

## File Responsibilities

### `src/app.js`

- Creates the Express app
- Registers body parsers
- Serves static files from `public`
- Defines the current `/` route
- Handles 404 and application errors

### `src/server.js`

- Imports the configured Express app
- Connects to MongoDB before listening
- Starts the HTTP server on `env.port`
- Handles graceful shutdown on `SIGINT`

### `src/config/env.js`

- Loads `.env` using `dotenv`
- Exposes normalized runtime settings:
  - `port`
  - `mongoUri`
  - `mongoDbName`

### `src/db/connection.js`

- Connects Mongoose to MongoDB
- Exposes `connectToDatabase()` and `closeDatabase()`

### `src/models/User.js`

- Defines the user schema with Mongoose
- Stores username, email, password, role, and active status

### `src/views/`

- Contains EJS templates for rendered HTML output
- `index.ejs` is the page currently rendered at `/`
- `layout.ejs` and `home.ejs` are present but not yet wired into the active route flow

### `scripts/check-setup.js`

- Verifies `.env`
- Checks installed dependencies
- Confirms required environment variables exist
- Tests MongoDB connectivity
- Verifies expected directories exist

### `scripts/seedUser.js`

- Connects using the shared DB module
- Checks whether the default admin already exists
- Creates the admin user if missing

## Getting Started

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

```bash
cp .env.example .env
```

Expected values:

```env
PORT=3000
MONGODB_URI=mongodb://127.0.0.1:27017
MONGODB_DB=cinevillage
```

### 3. Start MongoDB

```bash
docker compose up -d
```

### 4. Verify Setup

```bash
npm run check
```

### 5. Start the App

```bash
npm run dev
```

Visit `http://localhost:3000`.

## Dependencies

| Package | Purpose |
| ------- | ------- |
| express | Web framework |
| ejs | Templating engine |
| mongoose | MongoDB ODM |
| mongodb | MongoDB driver used by tooling/dependencies |
| dotenv | Environment variable loading |
| nodemon | Development auto-reload |
| bcrypt | Password hashing dependency for user auth work |
| express-session | Session support for future auth work |
| connect-mongo | Mongo-backed session storage for future auth work |

## Current Limitations

- Only the root route `/` is implemented in the app
- Layout and dashboard templates exist but are not fully integrated
- Authentication is not yet implemented
- The repository structure is simpler than a full MVC app with controllers and route modules

## Troubleshooting

**MongoDB connection issues**

- Confirm the container is running: `docker compose ps`
- Verify `MONGODB_URI` and `MONGODB_DB` in `.env`
- Check container logs: `docker compose logs database`

**Port already in use**

- Change `PORT` in `.env`

**Module not found:**

- Run `npm install`
- Check import paths are correct

---

## 📖 Useful Commands

```bash
# Development
npm run dev          # Start with nodemon (auto-reload)

# Production
npm start            # Start server

# MongoDB
docker pull mongodb/mongodb-community-server:latest
docker run --name mongo-crm -p 27017:27017 -d mongodb/mongodb-community-server:latest
docker stop mongo-crm
docker start mongo-crm
docker rm -f mongo-crm
mongosh "mongodb://127.0.0.1:27017"
```

---

**Remember:** This is a traditional server-rendered app. All logic happens on the server. Forms submit to server, server processes, server renders new HTML and sends back to client.
