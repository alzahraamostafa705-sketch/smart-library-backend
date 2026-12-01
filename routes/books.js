const express = require("express");
const mongoose = require("mongoose");
const Book = require("../models/Book");
const Loan = require("../models/Loan");
const Review = require("../models/Review");
const { protect, authorize } = require("../middleware/auth");
const upload = require("../middleware/upload");
const asyncHandler = require("../utils/asyncHandler");
const reviewRoutes = require("./reviews");

const router = express.Router();

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Whenever an address contains :id, check it is a real MongoDB id first.
router.param("id", (req, res, next, id) => {
  if (!mongoose.isValidObjectId(id)) {
    return res.status(404).json({ message: "Book not found." });
  }
  next();
});

// GET /api/books?search=clean&category=Computer Science   (anyone)
router.get(
  "/",
  asyncHandler(async (req, res) => {
    const filter = {};

    if (req.query.search) {
      const rx = new RegExp(escapeRegex(String(req.query.search)), "i");
      filter.$or = [{ title: rx }, { author: rx }];
    }
    if (req.query.category && req.query.category !== "All") {
      filter.category = String(req.query.category);
    }

    const books = await Book.find(filter).sort({ createdAt: -1 });
    res.json(books);
  })
);

// GET /api/books/:id   (anyone)
router.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const book = await Book.findById(req.params.id);
    if (!book) return res.status(404).json({ message: "Book not found." });
    res.json(book);
  })
);

// GET /api/books/:id/cover   -> sends the uploaded picture   (anyone)
router.get(
  "/:id/cover",
  asyncHandler(async (req, res) => {
    const book = await Book.findById(req.params.id).select(
      "+coverImage.data +coverImage.contentType"
    );
    if (!book || !book.coverImage || !book.coverImage.data) {
      return res.status(404).json({ message: "No cover image." });
    }
    res.set("Content-Type", book.coverImage.contentType);
    res.set("Cache-Control", "public, max-age=300");
    res.send(book.coverImage.data);
  })
);

// POST /api/books   (Librarian only)  - can include a picture in the field "cover"
router.post(
  "/",
  protect,
  authorize("Librarian"),
  upload.single("cover"),
  asyncHandler(async (req, res) => {
    const { title, author, category, copies, description, digitalUrl, coverUrl } = req.body;

    if (!title || !String(title).trim() || !author || !String(author).trim()) {
      return res.status(400).json({ message: "Title and author are required." });
    }

    const n = copies === undefined || copies === "" ? 1 : Number(copies);
    if (!Number.isInteger(n) || n < 0) {
      return res.status(400).json({ message: "Copies must be 0 or more." });
    }

    const book = new Book({
      title,
      author,
      category: category && String(category).trim() ? category : "General",
      copies: n,
      description: description && String(description).trim() ? description : "Library catalog item.",
      digitalUrl: digitalUrl || "",
      coverUrl: coverUrl || "",
    });

    // If a picture was uploaded, keep it and point coverUrl at it.
    if (req.file) {
      book.coverImage = { data: req.file.buffer, contentType: req.file.mimetype };
      book.coverUrl = `/api/books/${book._id}/cover`;
    }

    await book.save();
    res.status(201).json(book);
  })
);

// PUT /api/books/:id   (Librarian only)
router.put(
  "/:id",
  protect,
  authorize("Librarian"),
  upload.single("cover"),
  asyncHandler(async (req, res) => {
    const book = await Book.findById(req.params.id);
    if (!book) return res.status(404).json({ message: "Book not found." });

    const { title, author, category, copies, description, digitalUrl, coverUrl } = req.body;

    if (title !== undefined) {
      if (!String(title).trim()) return res.status(400).json({ message: "Title cannot be empty." });
      book.title = title;
    }
    if (author !== undefined) {
      if (!String(author).trim()) return res.status(400).json({ message: "Author cannot be empty." });
      book.author = author;
    }
    if (category !== undefined) book.category = String(category).trim() || "General";
    if (description !== undefined) book.description = description;
    if (digitalUrl !== undefined) book.digitalUrl = digitalUrl;
    if (coverUrl !== undefined) book.coverUrl = coverUrl;
    if (copies !== undefined && copies !== "") {
      const n = Number(copies);
      if (!Number.isInteger(n) || n < 0) {
        return res.status(400).json({ message: "Copies must be 0 or more." });
      }
      book.copies = n;
    }

    // A new picture replaces the old one. "?v=" makes browsers fetch the new one.
    if (req.file) {
      book.coverImage = { data: req.file.buffer, contentType: req.file.mimetype };
      book.coverUrl = `/api/books/${book._id}/cover?v=${Date.now()}`;
    }

    await book.save();
    res.json(book);
  })
);

// DELETE /api/books/:id   (Librarian only)
router.delete(
  "/:id",
  protect,
  authorize("Librarian"),
  asyncHandler(async (req, res) => {
    const book = await Book.findById(req.params.id);
    if (!book) return res.status(404).json({ message: "Book not found." });

    const activeLoans = await Loan.countDocuments({ book: book._id, status: "active" });
    if (activeLoans > 0) {
      return res.status(409).json({ message: "This book is currently borrowed. Wait until it is returned." });
    }

    await Review.deleteMany({ book: book._id });
    await book.deleteOne();
    res.json({ message: "Book deleted.", id: req.params.id });
  })
);

// Reviews live under a book:  /api/books/:bookId/reviews
router.use("/:bookId/reviews", reviewRoutes);


module.exports = router;