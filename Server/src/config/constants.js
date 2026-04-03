/**
 * Application-wide constants
 * Centralized location for all magic numbers and strings
 */

// Time constants (in milliseconds)
const TIME = {
  ONE_MINUTE_MS: 60 * 1000,
  THIRTY_MINUTES_MS: 30 * 60 * 1000,
  ONE_HOUR_MS: 60 * 60 * 1000,
  ONE_DAY_MS: 24 * 60 * 60 * 1000,
};

// Movie status values
const MOVIE_STATUS = {
  NOW_SHOWING: "Now Showing",
  COMING_SOON: "Coming Soon",
  ARCHIVED: "Archived",
};

// Screening status values
const SCREENING_STATUS = {
  SCHEDULED: "scheduled",
  CANCELLED: "cancelled",
};

// Movie genres
const MOVIE_GENRES = {
  ACTION: "Action",
  COMEDY: "Comedy",
  DRAMA: "Drama",
  HORROR: "Horror",
  THRILLER: "Thriller",
};

// Movie ratings
const MOVIE_RATINGS = {
  G: "G",
  PG13: "PG13",
  NC16: "NC16",
};

// Seat types
const SEAT_TYPES = {
  STANDARD: "standard",
  WHEELCHAIR: "wheelchair",
};

// Audit log actions
const AUDIT_ACTIONS = {
  CREATE: "create",
  UPDATE: "update",
  ARCHIVE: "archive",
  DELETE: "delete",
  CANCEL: "cancel",
};

// Entity types for audit log
const ENTITY_TYPES = {
  MOVIE: "Movie",
  HALL: "Hall",
  SCREENING: "Screening",
  SEAT_PLAN: "SeatPlan",
  OPERATIONS: "Operations",
};

// Pagination and limits
const LIMITS = {
  AUDIT_LOG_MAX: 300,
  DEFAULT_PAGE_SIZE: 50,
};

// Default operation hours
const DEFAULT_HOURS = {
  OPEN_TIME: "09:00",
  CLOSE_TIME: "23:00",
};

// Days of week (0 = Sunday, 6 = Saturday)
const DAYS_OF_WEEK = {
  SUNDAY: 0,
  MONDAY: 1,
  TUESDAY: 2,
  WEDNESDAY: 3,
  THURSDAY: 4,
  FRIDAY: 5,
  SATURDAY: 6,
};

module.exports = {
  TIME,
  MOVIE_STATUS,
  SCREENING_STATUS,
  MOVIE_GENRES,
  MOVIE_RATINGS,
  SEAT_TYPES,
  AUDIT_ACTIONS,
  ENTITY_TYPES,
  LIMITS,
  DEFAULT_HOURS,
  DAYS_OF_WEEK,
};
