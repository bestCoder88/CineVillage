#!/usr/bin/env node
// Interactive local setup only. Never supply passwords as command-line arguments.
const fs = require("node:fs");
const readline = require("node:readline/promises");
const { Writable } = require("node:stream");
const mongoose = require("mongoose");
const dotenv = require("dotenv");
const User = require("../src/models/User");
const { getPasswordValidationErrors } = require("../src/utils/passwordPolicy");

async function promptManager() {
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    throw new Error("Use an interactive terminal.");
  }
  let hidden = false;
  const output = new Writable({
    write(chunk, encoding, done) {
      if (!hidden) process.stdout.write(chunk);
      done();
    },
  });
  const rl = readline.createInterface({ input: process.stdin, output, terminal: true });
  try {
    const username = (await rl.question("Manager username: ")).trim();
    const email = (await rl.question("Manager email: ")).trim().toLowerCase();
    if (username.length < 3 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new Error("Enter a username of at least three characters and a valid email.");
    }
    process.stdout.write("Password (hidden): ");
    hidden = true;
    const password = await rl.question("");
    process.stdout.write("\nConfirm password (hidden): ");
    const confirmation = await rl.question("");
    process.stdout.write("\n");
    if (password !== confirmation) throw new Error("Passwords do not match.");
    const errors = getPasswordValidationErrors(password);
    if (Buffer.byteLength(password) > 72) errors.push("Use at most 72 bytes.");
    if (errors.length) throw new Error(errors.join(" "));
    return { username, email, password, role: "manager" };
  } finally {
    rl.close();
  }
}

async function seedUser() {
  const config = fs.existsSync(".env") ? dotenv.parse(fs.readFileSync(".env")) : {};
  const uri = process.env.MONGODB_URI || config.MONGODB_URI || "mongodb://localhost:27017";
  if (!/^mongodb:\/\/(localhost|127\.0\.0\.1)(:27017)?\/?$/.test(uri) ||
      (process.env.NODE_ENV || config.NODE_ENV) === "production") {
    console.error("This script only supports local development MongoDB.");
    process.exitCode = 1;
    return;
  }
  const manager = await promptManager().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
  if (!manager) return;
  await mongoose.connect("mongodb://127.0.0.1:27017", {
    dbName: process.env.MONGODB_DB || config.MONGODB_DB || "cinevillage",
    directConnection: true,
    serverSelectionTimeoutMS: 3000,
  });
  await User.init();
  if (await User.exists({ $or: [{ username: manager.username }, { email: manager.email }] })) {
    console.log("Username or email already exists. No account changed.");
    return;
  }
  await User.create(manager);
  console.log("Local manager created.");
}

seedUser().catch(() => {
  console.error("Could not create the local manager. Check MongoDB and account details.");
  process.exitCode = 1;
}).finally(() => mongoose.disconnect());
