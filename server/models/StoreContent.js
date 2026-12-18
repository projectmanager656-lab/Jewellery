import mongoose from "mongoose";

const storeContentSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true, default: "home" },
  announcement: { type: String, trim: true, maxlength: 180, default: "A considered collection · Wattamwar Jewellers" },
  heroEyebrow: { type: String, trim: true, maxlength: 120, default: "WATTAMWAR JEWELLERS · FINE JEWELLERY" },
  heroTitle: { type: String, trim: true, maxlength: 180, default: "Jewellery for the moments that become yours." },
  heroDescription: { type: String, trim: true, maxlength: 500, default: "Discover thoughtfully chosen gold and diamond designs, and speak with our showroom about the details that matter." },
  heroImage: { type: String, trim: true, maxlength: 2048, default: "/wattamwar-showroom.jpg" },
  newsletterTitle: { type: String, trim: true, maxlength: 140, default: "A note from the showroom" },
  newsletterDescription: { type: String, trim: true, maxlength: 300, default: "Occasional collection notes and new arrivals." },
}, { timestamps: true });

export const StoreContent = mongoose.model("StoreContent", storeContentSchema);
