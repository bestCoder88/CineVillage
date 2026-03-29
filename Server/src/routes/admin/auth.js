const express = require("express");
const bcrypt = require("bcrypt");
const User = require("../../models/User");

const router = express.Router();

// Public route - Login page
router.get("/login", (req, res) => {
  res.render("./auth/login");
});

// Public route - Handle login
router.post("/dologin", async (req, res) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.redirect("/login");
    }

    const foundUser = await User.getUserByUsername(username);

    if (!foundUser) {
      return res.redirect("/login");
    }

    if (!foundUser.isActive) {
      return res.redirect("/login");
    }

    // Compare password with hashed password
    const isPasswordValid = await bcrypt.compare(password, foundUser.password);

    if (!isPasswordValid) {
      return res.redirect("/login");
    }

    // Set session
    req.session.userId = foundUser._id;
    req.session.username = foundUser.username;
    req.session.role = foundUser.role;

    // Redirect to home
    res.redirect("/");
  } catch (error) {
    console.error("Login error:", error);
    res.redirect("/login");
  }
});

router.get("/logout", (req, res) => {
  if (req.session) {
    req.session.destroy((err) => {
      if (err) {
        console.error("Logout error:", err);
      }
      res.redirect("/login");
    });
  } else {
    res.redirect("/login");
  }
});

module.exports = router;
