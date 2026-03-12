#!/usr/bin/env node

/**
 * Setup verification script
 * Run this to check if your environment is properly configured
 */

const fs = require("fs");
const path = require("path");

console.log("🔍 CineVillage Setup Verification\n");

let hasErrors = false;

// Check 1: .env file exists
console.log("1. Checking .env file...");
const envPath = path.join(__dirname, "../.env");
if (fs.existsSync(envPath)) {
  console.log("   ✅ .env file exists\n");
} else {
  console.log("   ❌ .env file not found! Copy .env.example to .env\n");
  hasErrors = true;
}

// Check 2: Required npm packages
console.log("2. Checking dependencies...");
try {
  require("express");
  require("mongodb");
  require("ejs");
  require("dotenv");
  console.log("   ✅ All dependencies installed\n");
} catch (error) {
  console.log("   ❌ Missing dependencies! Run: npm install\n");
  hasErrors = true;
}

// Check 3: Environment variables
console.log("3. Checking environment variables...");
require("dotenv").config();

const requiredEnvVars = ["PORT", "MONGODB_URI", "MONGODB_DB", "SESSION_SECRET"];
const missingVars = [];

requiredEnvVars.forEach((varName) => {
  if (!process.env[varName]) {
    missingVars.push(varName);
  }
});

if (missingVars.length === 0) {
  console.log("   ✅ All environment variables set\n");
} else {
  console.log(`   ❌ Missing variables in .env: ${missingVars.join(", ")}\n`);
  hasErrors = true;
}

// Check 4: MongoDB connection
console.log("4. Testing MongoDB connection...");

async function checkMongoDB() {
  const { connectToDatabase, closeDatabase } = require("../src/db/connection");

  // Set timeout to prevent indefinite blocking
  const timeoutPromise = new Promise((_, reject) =>
    setTimeout(() => reject(new Error("Connection timeout")), 5000),
  );

  try {
    await Promise.race([connectToDatabase(), timeoutPromise]);
    console.log("   ✅ MongoDB connection successful\n");
    await closeDatabase();
  } catch (error) {
    console.log("   ❌ MongoDB connection failed!");
    console.log("   Error:", error.message);
    console.log("   Make sure Docker MongoDB is running:");
    console.log(
      "   docker run --name mongo-crm -p 27017:27017 -d mongodb/mongodb-community-server:latest\n",
    );
    hasErrors = true;
  }
}

// Check 5: Required directories
console.log("5. Checking directory structure...");
const requiredDirs = [
  "src",
  "src/config",
  "src/controllers",
  "src/db",
  "src/middlewares",
  "src/models",
  "src/routes",
  "src/views",
  "public",
  "public/css",
];

const missingDirs = [];
requiredDirs.forEach((dir) => {
  const dirPath = path.join(__dirname, "..", dir);
  if (!fs.existsSync(dirPath)) {
    missingDirs.push(dir);
  }
});

if (missingDirs.length === 0) {
  console.log("   ✅ All directories exist\n");
} else {
  console.log(`   ❌ Missing directories: ${missingDirs.join(", ")}\n`);
  hasErrors = true;
}

// Run async checks
checkMongoDB().then(() => {
  console.log("═".repeat(50));
  if (hasErrors) {
    console.log("\n❌ Setup incomplete. Please fix the errors above.\n");
    process.exit(1);
  } else {
    console.log("\n✅ Setup complete! You're ready to go!");
    console.log("\nRun 'npm run dev' to start the server.\n");
    process.exit(0);
  }
});
