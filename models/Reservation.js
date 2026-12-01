const mongoose = require("mongoose");

const reservationSchema = new mongoose.Schema(
  {
    student: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    books: [{ type: mongoose.Schema.Types.ObjectId, ref: "Book", required: true }],
    status: {
      type: String,
      enum: ["pending", "fulfilled", "rejected", "cancelled"],
      default: "pending",
    },
  },
  { timestamps: true }
);

reservationSchema.set("toJSON", {
  transform: (doc, ret) => {
    ret.id = ret._id;
    delete ret._id;
    delete ret.__v;
    return ret;
  },
});

module.exports = mongoose.model("Reservation", reservationSchema);