#!/usr/bin/env node

const { connectToDatabase, closeDatabase } = require("../src/db/connection");
const { BookingSeat, BOOKING_SEAT_STATUS } = require("../src/models/BookingSeat");

async function migrateBookingSeatStatuses() {
  await connectToDatabase();

  const toSoldResult = await BookingSeat.updateMany(
    { status: "confirmed" },
    { $set: { status: BOOKING_SEAT_STATUS.SOLD } },
  );

  const toCancelledResult = await BookingSeat.updateMany(
    { status: "reserved" },
    { $set: { status: BOOKING_SEAT_STATUS.CANCELLED } },
  );

  const clearReservedUntilResult = await BookingSeat.updateMany(
    { reservedUntil: { $exists: true } },
    { $unset: { reservedUntil: "" } },
  );

  const syncResult = await BookingSeat.syncIndexes();

  console.log("BookingSeat status migration completed.");
  console.log(`confirmed -> sold: ${toSoldResult.modifiedCount}`);
  console.log(`reserved -> cancelled: ${toCancelledResult.modifiedCount}`);
  console.log(`reservedUntil removed: ${clearReservedUntilResult.modifiedCount}`);
  console.log("Indexes synced:", syncResult);
}

migrateBookingSeatStatuses()
  .catch((error) => {
    console.error("Migration failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeDatabase();
  });
