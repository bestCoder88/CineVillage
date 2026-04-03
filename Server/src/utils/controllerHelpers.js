const mongoose = require("mongoose");

/**
 * Custom HTTP error class for throwing in controllers.
 * Works with Express global error handler.
 */
class HttpError extends Error {
  constructor(statusCode, message, code = null) {
    super(message);
    this.status = statusCode;
    this.code =
      code || (statusCode === 404 ? "NOT_FOUND" : "HTTP_ERROR");
    this.name = "HttpError";
  }
}

/**
 * Wrap an async route handler to forward errors to Express error middleware.
 * Eliminates manual try/catch in handlers that don't need custom error handling.
 * @param {Function} fn - Async route handler (req, res, next) => Promise
 * @returns {Function} Wrapped handler
 */
function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

/**
 * Find a document by ID from request params, or throw 404.
 * Combines ID validation + fetch + not-found check.
 * @param {Model} Model - Mongoose model
 * @param {string} id - Document ID (typically from req.params.id)
 * @param {string} entityName - Name for error messages (e.g., "Hall", "Movie")
 * @param {Object} options - Options
 * @param {Array|string} options.populate - Fields to populate
 * @returns {Promise<Document>} The found document
 * @throws {HttpError} 404 if ID invalid or document not found
 */
async function requireEntity(Model, id, entityName, { populate } = {}) {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new HttpError(404, `${entityName} not found`, "NOT_FOUND");
  }

  let query = Model.findById(id);
  if (populate) {
    query = query.populate(populate);
  }

  const doc = await query;
  if (!doc) {
    throw new HttpError(404, `${entityName} not found`, "NOT_FOUND");
  }

  return doc;
}

function isValidObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id);
}

function renderForm(res, view, data, statusCode = 200) {
  return res.status(statusCode).render(view, data);
}

function renderErrorPage(res, { statusCode, title, message }) {
  return res.status(statusCode).render("error", {
    title,
    message,
    statusCode,
  });
}

function isDuplicateKeyError(error) {
  return error && error.code === 11000;
}

/**
 * Escape special regex characters for safe use in RegExp.
 * @param {string} text - The text to escape
 * @returns {string} The escaped text
 */
function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

module.exports = {
  HttpError,
  asyncHandler,
  requireEntity,
  isValidObjectId,
  renderForm,
  renderErrorPage,
  isDuplicateKeyError,
  escapeRegex,
};
