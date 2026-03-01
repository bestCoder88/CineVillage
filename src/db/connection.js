/**
 * MongoDB Connection using Mongoose
 * Handles all database connection lifecycle
 */

const mongoose = require("mongoose");
const { env } = require("../config/env");

/**
 * Connects to MongoDB using Mongoose
 * @returns {Promise<Mongoose.Connection>} Mongoose connection instance
 */
async function connectToDatabase() {
  try {
    await mongoose.connect(env.mongoUri, {
      dbName: env.mongoDbName,
    });
    console.log(`✓ Connected to MongoDB: ${env.mongoDbName}`);
    return mongoose.connection;
  } catch (error) {
    console.error("✗ MongoDB connection error:", error);
    throw error;
  }
}

/**
 * Closes the database connection
 */
async function closeDatabase() {
  try {
    await mongoose.disconnect();
    console.log("✓ MongoDB connection closed");
  } catch (error) {
    console.error("✗ Error closing connection:", error);
    throw error;
  }
}

module.exports = {
  connectToDatabase,
  closeDatabase,
  mongoose,
};
