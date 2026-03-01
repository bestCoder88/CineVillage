const mongoose = require("mongoose");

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

module.exports = {
  isValidObjectId,
  renderForm,
  renderErrorPage,
  isDuplicateKeyError,
};
