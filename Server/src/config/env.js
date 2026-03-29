const dotenv = require("dotenv");
dotenv.config();

function splitCsv(value = "") {
  return String(value)
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
}

function requireEnv(name) {
  const value = process.env[name];
  if (!value || value.trim() === "") {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

const env = {
  port: process.env.PORT || 3000,
  mongoUri: process.env.MONGODB_URI || "mongodb://127.0.0.1:27017",
  mongoDbName: process.env.MONGODB_DB || "cinevillage",
  clientOrigins: splitCsv(
    process.env.CLIENT_ORIGINS ||
      process.env.CLIENT_ORIGIN ||
      "http://localhost:5173,http://127.0.0.1:5173",
  ),
  sessionSecret: requireEnv("SESSION_SECRET"),
  jwtSecret: requireEnv("JWT_SECRET"),
};

module.exports = { env };
