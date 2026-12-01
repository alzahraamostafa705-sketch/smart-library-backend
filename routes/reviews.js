const express = require("express");
const mongoose = require("mongoose");
const Book = require("../models/Book");
const Loan = require("../models/Loan");
const Review = require("../models/Review");
const { protect } = require("../middleware/auth");
const asyncHandler = require("../utils/asyncHandler");

// mergeParams lets this file read :bookId from the address in books.js
const router = express.Router({ mergeParams: true });

// Check the book id is real before anything else.
router.use((req, res, next) => {
  if (!mongoose.isValidObjectId(req.params.bookId)) {
    return res.status(404).json({ message: "Book not found." });
  }
  next();
});

// GET /api/books/:bookId/reviews   (anyone)
router.get(
  "/",
  asyncHandler(async (req, res) => {
    const reviews = await Review.find({ book: req.params.bookId })
      .populate("user", "name")
      .sort({ createdAt: -1 });
    res.json(reviews);
  })
);

// POST /api/books/:bookId/reviews   (logged in + must have borrowed the book)
router.post(
  "/",
  protect,
  asyncHandler(async (req, res) => {
    const { rating, comment } = req.body;

    const book = await Book.findById(req.params.bookId);
    if (!book) return res.status(404).json({ message: "Book not found." });

    const r = Number(rating);
    if (!Number.isInteger(r) || r < 1 || r > 5) {
      return res.status(400).json({ message: "Rating must be from 1 to 5." });
    }
    if (!comment || !String(comment).trim()) {
      return res.status(400).json({ message: "Please write a comment." });
    }

    // Project rule: only borrowers can review.
    const borrowed = await Loan.exists({ book: book._id, student: req.user._id });
    if (!borrowed) {
      return res
        .status(403)
        .json({ message: "Only students who borrowed this book can review it." });
    }

    // One review per person per book.
    const already = await Review.exists({ book: book._id, user: req.user._id });
    if (already) {
      return res.status(409).json({ message: "You already reviewed this book." });
    }

    const review = await Review.create({
      book: book._id,
      user: req.user._id,
      rating: r,
      comment,
    });
    await review.populate("user", "name");

    res.status(201).json(review);
  })
);

module.exports = router;