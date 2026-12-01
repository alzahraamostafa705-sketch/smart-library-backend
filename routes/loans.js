const express = require("express");
const mongoose = require("mongoose");
const Book = require("../models/Book");
const Loan = require("../models/Loan");
const Reservation = require("../models/Reservation");
const { protect, authorize } = require("../middleware/auth");
const asyncHandler = require("../utils/asyncHandler");

const router = express.Router();
router.use(protect); // every route here needs a login

// POST /api/loans/checkout   body: { "reservationId": "...", "days": 14 }   (Librarian)
// Gives the reserved books to the student and lowers the stock.
router.post(
  "/checkout",
  authorize("Librarian"),
  asyncHandler(async (req, res) => {
    const { reservationId } = req.body;
    const days = Number(req.body.days) || 14;

    if (!mongoose.isValidObjectId(reservationId)) {
      return res.status(400).json({ message: "A valid reservationId is required." });
    }
    if (days < 1 || days > 60) {
      return res.status(400).json({ message: "Loan period must be 1 to 60 days." });
    }

    const reservation = await Reservation.findById(reservationId);
    if (!reservation) return res.status(404).json({ message: "Reservation not found." });
    if (reservation.status !== "pending") {
      return res.status(409).json({ message: `Reservation is already ${reservation.status}.` });
    }

    // Take one copy from each book.
    // "copies > 0" is checked inside the SAME database operation, so two
    // librarians can never take the last copy at the same time.
    const taken = [];
    for (const bookId of reservation.books) {
      const book = await Book.findOneAndUpdate(
        { _id: bookId, copies: { $gt: 0 } },
        { $inc: { copies: -1 } },
        { new: true }
      );

      if (!book) {
        // One book has no copies left: put back the ones we already took.
        for (const id of taken) {
          await Book.findByIdAndUpdate(id, { $inc: { copies: 1 } });
        }
        return res.status(409).json({ message: "One of the reserved books is out of stock." });
      }
      taken.push(bookId);
    }

    const dueDate = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
    const loans = await Loan.insertMany(
      reservation.books.map((bookId) => ({
        student: reservation.student,
        book: bookId,
        reservation: reservation._id,
        dueDate,
      }))
    );

    reservation.status = "fulfilled";
    await reservation.save();

    res.status(201).json({ message: "Checked out.", loans });
  })
);

// GET /api/loans?status=active
// A student sees only their own loans. A librarian sees all.
router.get(
  "/",
  asyncHandler(async (req, res) => {
    const filter = req.user.role === "Librarian" ? {} : { student: req.user._id };
    if (req.query.status) filter.status = String(req.query.status);

    const loans = await Loan.find(filter)
      .populate("book", "title author")
      .populate("student", "name email studentId")
      .sort({ createdAt: -1 });

    res.json(loans);
  })
);

// PUT /api/loans/:id/return   (Librarian)  -> the stock goes back up by 1
router.put(
  "/:id/return",
  authorize("Librarian"),
  asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ message: "Loan not found." });
    }

    // Only an ACTIVE loan can be returned. This stops returning twice,
    // which would create copies out of nothing.
    const loan = await Loan.findOneAndUpdate(
      { _id: req.params.id, status: "active" },
      { status: "returned", returnedAt: new Date() },
      { new: true }
    );
    if (!loan) {
      return res.status(409).json({ message: "Loan not found or already returned." });
    }

    await Book.findByIdAndUpdate(loan.book, { $inc: { copies: 1 } });
    res.json(loan);
  })
);

module.exports = router;