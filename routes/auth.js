const express = require("express");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const asyncHandler = require("../utils/asyncHandler");
const { protect } = require("../middleware/auth");

const router = express.Router();

// Makes the login ticket (token), valid for 7 days
const makeToken = (user) =>
  jwt.sign({ id: user._id }, process.env.JWT_SECRET, { expiresIn: "7d" });

// POST /api/auth/register
router.post(
  "/register",
  asyncHandler(async (req, res) => {
    const { name, email, studentId, password, role, librarianCode } = req.body;

    if (!name || !email || !studentId || !password) {
      return res.status(400).json({ message: "Please fill in all required fields." });
    }
    if (!String(email).includes("@")) {
      return res.status(400).json({ message: "Please enter a valid email address." });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ message: "Password must be at least 6 characters." });
    }

    const exists = await User.findOne({ email: String(email).toLowerCase() });
    if (exists) {
      return res.status(409).json({ message: "This email is already registered." });
    }

    let finalRole = "Student";
    if (role === "Librarian") {
      if (!process.env.LIBRARIAN_SECRET || librarianCode !== process.env.LIBRARIAN_SECRET) {
        return res.status(403).json({ message: "Wrong librarian code." });
      }
      finalRole = "Librarian";
    }

    const user = await User.create({ name, email, studentId, password, role: finalRole });
    res.status(201).json({ token: makeToken(user), user });
  })
);

// POST /api/auth/login
router.post(
  "/login",
  asyncHandler(async (req, res) => {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ message: "Please enter your email and password." });
    }

    const user = await User.findOne({ email: String(email).toLowerCase() }).select("+password");

    if (!user || !(await user.matchPassword(password))) {
      return res.status(401).json({ message: "Wrong email or password." });
    }

    res.json({ token: makeToken(user), user });
  })
);

// GET /api/auth/profile  ("who am I?")
router.get("/profile", protect, (req, res) => {
  res.json(req.user);
});

// PUT /api/auth/profile  (edit my name or student ID)
router.put(
  "/profile",
  protect,
  asyncHandler(async (req, res) => {
    const { name, studentId } = req.body;

    if (name !== undefined) {
      if (!String(name).trim()) {
        return res.status(400).json({ message: "Name cannot be empty." });
      }
      req.user.name = name;
    }
    if (studentId !== undefined && String(studentId).trim()) {
      req.user.studentId = studentId;
    }

    await req.user.save();
    res.json(req.user);
  })
);

module.exports = router;