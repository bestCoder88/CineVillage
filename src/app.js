const express = require("express");
const path = require("path");
const session = require("express-session");
const csrf = require("csurf");
const { MongoStore } = require("connect-mongo");
const { TIME } = require("./config/constants");
const { env } = require("./config/env");
const authRoutes = require("./routes/auth");
const hallRoutes = require("./routes/halls");
const seatPlanRoutes = require("./routes/seatPlans");
const movieRoutes = require("./routes/movies");
const screeningRoutes = require("./routes/screenings");
const operationsRoutes = require("./routes/operations");
const settingsRoutes = require("./routes/settings");
const dashboardController = require("./controllers/dashboardController");
const requireAuth = require("./middlewares/requireAuth");

const app = express();

// View engine setup 
app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));

// Session middleware setup
app.use(
  session({
    secret: env.sessionSecret,
    resave: false,
    saveUninitialized: false,
    store: MongoStore.create({
      mongoUrl: `${env.mongoUri}/${env.mongoDbName}`,
      touchAfter: 24 * 3600, // Lazy session update - 24 hours
    }),
    cookie: {
      secure: process.env.NODE_ENV === "production",
      httpOnly: true,
      maxAge: TIME.ONE_DAY_MS,
    },
  }),
);

// Body parsing middleware
app.use(express.urlencoded({ extended: true })); // For form submissions
app.use(express.json()); // For JSON payloads

// Static files (CSS, JS, images)
app.use(express.static(path.join(__dirname, "../public")));

// CSRF protection for all state-changing requests.
const csrfProtection = csrf();
app.use(csrfProtection);
app.use((req, res, next) => {
  res.locals.csrfToken = req.csrfToken();
  next();
});

// Routes

// Use auth routes
app.use(authRoutes);

// Protected routes
app.use("/halls", requireAuth, hallRoutes);
app.use("/seat-plans", requireAuth, seatPlanRoutes);
app.use("/movies", requireAuth, movieRoutes);
app.use("/screenings", requireAuth, screeningRoutes);
app.use("/operations", requireAuth, operationsRoutes);
app.use("/settings", requireAuth, settingsRoutes);

// Protected route - Dashboard (Home)
app.get("/", requireAuth, dashboardController.showDashboard);

// 404 Error handler
app.use((req, res) => {
  res.status(404).render("error", {
    title: "Page Not Found",
    message: "The page you are looking for does not exist.",
    statusCode: 404,
  });
});

// Global error handler
app.use((err, req, res, next) => {
  if (err && err.code === "EBADCSRFTOKEN") {
    return res.status(403).render("error", {
      title: "Invalid Request",
      message:
        "Your form session has expired or the request is invalid. Please refresh and try again.",
      statusCode: 403,
    });
  }

  console.error("Error:", err);
  res.status(err.status || 500).render("error", {
    title: "Error",
    message: err.message || "Something went wrong!",
    statusCode: err.status || 500,
  });
});

module.exports = app;
