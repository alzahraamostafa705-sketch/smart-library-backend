const mongoose = require("mongoose");

const bookSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    author: { type: String, required: true, trim: true },
    category: { type: String, default: "General", trim: true },
    // copies = how many physical copies are on the shelf right now
    copies: { type: Number, default: 1, min: 0 },
    description: { type: String, default: "Library catalog item.", trim: true },
    // link to an online (digital) copy, optional
    digitalUrl: { type: String, default: "", trim: true },
    // the cover address: an outside link, or "/api/books/<id>/cover" for an uploaded image
    coverUrl: { type: String, default: "" },
    // the uploaded picture itself, saved inside MongoDB
    coverImage: {
      data: { type: Buffer, select: false },
      contentType: { type: String, select: false },
    },
  },
  { timestamps: true }
);

bookSchema.set("toJSON", {
  transform: (doc, ret) => {
    ret.id = ret._id;
    if (ret.copies !== undefined) ret.available = ret.copies > 0;
    delete ret._id;
    delete ret.__v;
    delete ret.coverImage; // never send the heavy picture inside book data
    return ret;
  },
});

module.exports = mongoose.model("Book", bookSchema);