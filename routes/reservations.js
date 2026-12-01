const express = require("express");
const mongoose = require("mongoose");
const Book = require("../models/Book");
const Reservation = require("../models/Reservation");
const { protect, authorize } = require("../middleware/auth");
const asyncHandler = require("../utils/asyncHandler");

const router = express.Router();
router.use(protect); // every route in this file needs a login

// POST /api/reservations   body: { "bookIds": ["id1", "id2"] }   (Student)
router.post(
  "/",
  authorize("Student"),
  asyncHandler(async (req, res) => {
    const { bookIds } = req.body;

    if (!Array.isArray(bookIds) || bookIds.length === 0) {
      return res.status(400).json({ message: "Your basket is empty." });
    }

    // Remove duplicates, then check every id is valid.
    const ids = [...new Set(bookIds.map(String))];
    if (!ids.every((id) => mongoose.isValidObjectId(id))) {
      return res.status(400).json({ message: "Invalid book in basket." });
    }

    // Do all these books exist?
    const books = await Book.find({ _id: { $in: ids } });
    if (books.length !== ids.length) {
      return res.status(404).json({ message: "One of the books no longer exists." });
    }

    // Is any of them out of stock?
    const outOfStock = books.filter((b) => b.copies <= 0);
    if (outOfStock.length > 0) {
      return res.status(409).json({
        message: `Out of stock: ${outOfStock.map((b) => b.title).join(", ")}`,
      });
    }

    const reservation = await Reservation.create({ student: req.user._id, books: ids });
    await reservation.populate([
      { path: "books", select: "title author" },
      { path: "student", select: "name email studentId" },
    ]);

    res.status(201).json(reservation);
  })
);

// GET /api/reservations?status=pending
// A student sees only their own. A librarian sees everyone's.
router.get(
  "/",
  asyncHandler(async (req, res) => {
    const filter = req.user.role === "Librarian" ? {} : { student: req.user._id };
    if (req.query.status) filter.status = String(req.query.status);

    const list = await Reservation.find(filter)
      .populate("books", "title author")
      .populate("student", "name email studentId")
      .sort({ createdAt: -1 });

    res.json(list);
  })
);

// PUT /api/reservations/:id/reject   (Librarian)
router.put(
  "/:id/reject",
  authorize("Librarian"),
  asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ message: "Reservation not found." });
    }
    const reservation = await Reservation.findById(req.params.id);
    if (!reservation) return res.status(404).json({ message: "Reservation not found." });
    if (reservation.status !== "pending") {
      return res.status(409).json({ message: `Reservation is already ${reservation.status}.` });
    }

    reservation.status = "rejected";
    await reservation.save();
    res.json(reservation);
  })
);

// PUT /api/reservations/:id/cancel   (Student, only their own)
router.put(
  "/:id/cancel",
  authorize("Student"),
  asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ message: "Reservation not found." });
    }
    const reservation = await Reservation.findOne({ _id: req.params.id, student: req.user._id });
    if (!reservation) return res.status(404).json({ message: "Reservation not found." });
    if (reservation.status !== "pending") {
      return res.status(409).json({ message: `Reservation is already ${reservation.status}.` });
    }

    reservation.status = "cancelled";
    await reservation.save();
    res.json(reservation);
  })
);

module.exports = router;