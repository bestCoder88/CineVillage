require("./config/cinemaTime");
const express = require("express");
const path = require("path");
const { Router } = require("express");
const session = require("express-session");
const csrf = require("csurf");
const { MongoStore } = require("connect-mongo");
const { TIME } = require("./config/constants");
const { env } = require("./config/env");
const apiRoutes = require("./routes/api");
const authRoutes = require("./routes/admin/auth");
const hallRoutes = require("./routes/admin/halls");
const seatPlanRoutes = require("./routes/admin/seatPlans");
const movieRoutes = require("./routes/admin/movies");
const screeningRoutes = require("./routes/admin/screenings");
const bookingRoutes = require("./routes/admin/bookings");
const operationsRoutes = require("./routes/admin/operations");
const settingsRoutes = require("./routes/admin/settings");
const dashboardController = require("./controllers/admin/dashboardController");
const requireAuth = require("./middlewares/requireAuth");
const { fail } = require("./utils/apiResponse");

const app = express();
const adminRouter = Router();
const apiRouter = Router();
const adminSessionMiddleware = session({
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
});

// View engine setup 
app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));

// Body parsing middleware
app.use(express.urlencoded({ extended: true })); 
app.use(express.json()); 

// Static files (CSS, JS, images)
app.use(express.static(path.join(__dirname, "../public")));

// API CORS for client app (JWT Bearer, no cookies).
app.use("/api", (req, res, next) => {
  const requestOrigin = req.headers.origin;
  if (requestOrigin && env.clientOrigins.includes(requestOrigin)) {
    res.setHeader("Access-Control-Allow-Origin", requestOrigin);
    res.setHeader("Vary", "Origin");
  }

  res.setHeader(
    "Access-Control-Allow-Methods",
    "GET,POST,PATCH,PUT,DELETE,OPTIONS",
  );
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");

  if (req.method === "OPTIONS") {
    return res.sendStatus(204);
  }

  return next();
});

// API router: no session/csrf so token-auth JSON APIs are not coupled to admin form middleware.
apiRouter.use("/", apiRoutes);
app.use("/api", apiRouter);

// Admin router: keep existing session + CSRF behavior for EJS portal.
adminRouter.use(adminSessionMiddleware);
const csrfProtection = csrf();
adminRouter.use(csrfProtection);
adminRouter.use((req, res, next) => {
  res.locals.csrfToken = req.csrfToken();
  next();
});

// Use auth routes
adminRouter.use(authRoutes);

// Protected routes
adminRouter.use("/halls", requireAuth, hallRoutes);
adminRouter.use("/seat-plans", requireAuth, seatPlanRoutes);
adminRouter.use("/movies", requireAuth, movieRoutes);
adminRouter.use("/screenings", requireAuth, screeningRoutes);
adminRouter.use("/bookings", requireAuth, bookingRoutes);
adminRouter.use("/operations", requireAuth, operationsRoutes);
adminRouter.use("/settings", requireAuth, settingsRoutes);

// Protected route - Dashboard (Home)
adminRouter.get("/", requireAuth, dashboardController.showDashboard);
app.use(adminRouter);

function isApiRequest(req) {
  return req.originalUrl.startsWith("/api/");
}

// 404 Error handler
app.use((req, res) => {
  if (isApiRequest(req)) {
    return fail(res, {
      status: 404,
      code: "NOT_FOUND",
      message: "API route not found.",
    });
  }

  res.status(404).render("error", {
    title: "Page Not Found",
    message: "The page you are looking for does not exist.",
    statusCode: 404,
  });
});

// Global error handler
app.use((err, req, res, next) => {
  if (err && err.code === "EBADCSRFTOKEN") {
    if (isApiRequest(req)) {
      return fail(res, {
        status: 403,
        code: "INVALID_CSRF_TOKEN",
        message: "Invalid CSRF token.",
      });
    }

    return res.status(403).render("error", {
      title: "Invalid Request",
      message:
        "Your form session has expired or the request is invalid. Please refresh and try again.",
      statusCode: 403,
    });
  }

  console.error("Error:", err);

  if (isApiRequest(req)) {
    return fail(res, {
      status: err.status || 500,
      code: err.code || "INTERNAL_ERROR",
      message: err.message || "Something went wrong!",
    });
  }

  res.status(err.status || 500).render("error", {
    title: "Error",
    message: err.message || "Something went wrong!",
    statusCode: err.status || 500,
  });
});

module.exports = app;
