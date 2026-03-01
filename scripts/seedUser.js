#!/usr/bin/env node

/**
 * Seed script to create default admin user
 * Run: node scripts/seedUser.js
 */

const { connectToDatabase, closeDatabase } = require("../src/db/connection");
const User = require("../src/models/User");

const ADMIN_USER = {
  username: "admin",
  email: "admin@cinevillage.com",
  password: "123456", // Plain text - will be auto-hashed by User model
  role: "manager",
};

async function seedUser() {
  try {
    await connectToDatabase();

    const existingUser = await User.findOne({ email: ADMIN_USER.email }).lean();
    if (existingUser) {
      console.log("✓ Admin user already exists. Skipping seed.");
      return;
    }

    // Password will be auto-hashed by pre-save hook
    await User.create(ADMIN_USER);
    console.log("✓ Admin user created successfully");
    console.log(`  Username: ${ADMIN_USER.username}`);
    console.log(`  Password: ${ADMIN_USER.password}`);
  } catch (error) {
    console.error("✗ Error seeding user:", error.message);
    process.exitCode = 1;
  } finally {
    await closeDatabase();
  }

  if (process.exitCode !== 1) {
    process.exitCode = 0;
  }
}

seedUser().catch((error) => {
  console.error("✗ Unexpected seed error:", error.message);
  process.exit(1);
});
