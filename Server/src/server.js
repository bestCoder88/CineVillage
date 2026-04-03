const app = require("./app");
const { env } = require("./config/env");
const { connectToDatabase, closeDatabase } = require("./db/connection");
const {
  startExpiredSeatReservationCleanupJob,
} = require("./services/seatReservationService");

let server;
let stopSeatReservationCleanupJob = null;

async function startServer() {
  try {
    await connectToDatabase();
    stopSeatReservationCleanupJob = startExpiredSeatReservationCleanupJob();

    server = app.listen(env.port, () => {
      console.log(`✓ Server running on http://localhost:${env.port}`);
      console.log(`✓ Environment: ${process.env.NODE_ENV || "development"}`);
    });

    return server;
  } catch (error) {
    console.error("✗ Failed to start server:", error);
    process.exit(1);
  }
}

async function shutdown() {
  console.log("\n\nShutting down gracefully...");

  if (typeof stopSeatReservationCleanupJob === "function") {
    stopSeatReservationCleanupJob();
    stopSeatReservationCleanupJob = null;
  }

  if (server) {
    await new Promise((resolve, reject) => {
      server.close((error) => {
        if (error) return reject(error);
        resolve();
      });
    });
  }

  await closeDatabase();
}

// Only run server initialization and signal handlers if this file is executed directly
// This allows the module to be imported for testing without side effects
if (require.main === module) {
  process.on("SIGINT", async () => {
    try {
      await shutdown();
      process.exit(0);
    } catch (error) {
      console.error("✗ Error during shutdown:", error);
      process.exit(1);
    }
  });

  startServer();
}

module.exports = { startServer, shutdown };
