import mongoose from "mongoose";

const galleryItemSchema = new mongoose.Schema({
  url: { type: String, required: true, maxlength: 2048 },
  publicId: { type: String, default: "", maxlength: 500 },
  secureUrl: { type: String, default: "", maxlength: 2048 },
  storageKey: { type: String, required: true, maxlength: 500 },
  altText: { type: String, required: true, trim: true, maxlength: 240 },
  caption: { type: String, trim: true, maxlength: 240, default: "" },
  displayOrder: { type: Number, min: 0, default: 0 },
  isPublished: { type: Boolean, default: true, index: true },
}, { timestamps: true });

export const GalleryItem = mongoose.model("GalleryItem", galleryItemSchema);
