const express = require("express");
const path = require("path");
const session = require("express-session");
const { TIME } = require("./config/constants");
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

// View engine setup (EJS for server-side rendering)
app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));

// Session middleware setup
app.use(
  session({
    secret: process.env.SESSION_SECRET || "cinevillage-secret-key",
    resave: false,
    saveUninitialized: false,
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
  console.error("Error:", err);
  res.status(err.status || 500).render("error", {
    title: "Error",
    message: err.message || "Something went wrong!",
    statusCode: err.status || 500,
  });
});

module.exports = app;
