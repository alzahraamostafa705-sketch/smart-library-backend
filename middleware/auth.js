const jwt = require("jsonwebtoken");
const User = require("../models/User");
const asyncHandler = require("../utils/asyncHandler");

// protect: you must show a valid ticket.
// The frontend sends it like this:  Authorization: Bearer <token>
exports.protect = asyncHandler(async (req, res, next) => {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;

  if (!token) {
    return res.status(401).json({ message: "Please log in first." });
  }

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch (err) {
    return res.status(401).json({ message: "Session expired. Please log in again." });
  }

  const user = await User.findById(payload.id);
  if (!user) {
    return res.status(401).json({ message: "This account no longer exists." });
  }

  req.user = user; // remember who is asking, for the route after us
  next();          // "okay, you may pass"
});

// authorize("Librarian"): only these roles may pass.
exports.authorize =
  (...roles) =>
  (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ message: "You do not have permission to do this." });
    }
    next();
  };