const mongoose = require("mongoose");

const loanSchema = new mongoose.Schema(
  {
    student: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    book: { type: mongoose.Schema.Types.ObjectId, ref: "Book", required: true },
    reservation: { type: mongoose.Schema.Types.ObjectId, ref: "Reservation" },
    borrowedAt: { type: Date, default: Date.now },
    dueDate: { type: Date, required: true },
    returnedAt: { type: Date },
    status: { type: String, enum: ["active", "returned"], default: "active" },
  },
  { timestamps: true }
);

loanSchema.set("toJSON", {
  transform: (doc, ret) => {
    ret.id = ret._id;
    ret.overdue = ret.status === "active" && new Date(ret.dueDate) < new Date();
    delete ret._id;
    delete ret.__v;
    return ret;
  },
});

module.exports = mongoose.model("Loan", loanSchema);