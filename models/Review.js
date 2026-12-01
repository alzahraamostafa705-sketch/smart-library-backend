const mongoose = require("mongoose");

const reviewSchema = new mongoose.Schema(
  {
    book: { type: mongoose.Schema.Types.ObjectId, ref: "Book", required: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, required: true, trim: true, maxlength: 1000 },
  },
  { timestamps: true }
);

// One review per user per book.
reviewSchema.index({ book: 1, user: 1 }, { unique: true });

reviewSchema.set("toJSON", {
  transform: (doc, ret) => {
    ret.id = ret._id;
    // Your React page shows "reviewer": we fill it with the user's name.
    ret.reviewer = ret.user && ret.user.name ? ret.user.name : "Student";
    delete ret._id;
    delete ret.__v;
    delete ret.user;
    return ret;
  },
});

module.exports = mongoose.model("Review", reviewSchema);