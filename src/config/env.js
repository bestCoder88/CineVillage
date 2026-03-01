const dotenv = require("dotenv");
dotenv.config();

const env = {
  port: process.env.PORT || 3000,
  mongoUri: process.env.MONGODB_URI || "mongodb://127.0.0.1:27017",
  mongoDbName: process.env.MONGODB_DB || "cinevillage",
};

module.exports = { env };
