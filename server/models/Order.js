import mongoose from "mongoose";

const orderItemSchema = new mongoose.Schema({
  productId: { type: mongoose.Schema.Types.ObjectId, ref: "Product", required: true },
  code: { type: String, required: true },
  name: { type: String, required: true },
  image: { type: String, default: "" },
  size: { type: String, default: "" },
  unitPrice: { type: Number, required: true, min: 0 },
  quantity: { type: Number, required: true, min: 1 },
}, { _id: false });

const orderSchema = new mongoose.Schema({
  orderNumber: { type: String, required: true, unique: true, index: true },
  customerId: { type: mongoose.Schema.Types.ObjectId, ref: "Customer", default: null, index: true },
  customerName: { type: String, required: true, trim: true, maxlength: 160 },
  email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254, index: true },
  phone: { type: String, required: true, trim: true, maxlength: 40 },
  address: { type: String, trim: true, maxlength: 1000, default: "" },
  items: { type: [orderItemSchema], required: true, validate: (items) => items.length > 0 },
  subtotal: { type: Number, required: true, min: 0 },
  status: { type: String, enum: ["pending", "confirmed", "processing", "ready", "completed", "cancelled"], default: "pending", index: true },
  paymentStatus: { type: String, enum: ["unpaid", "paid", "refunded"], default: "unpaid", index: true },
  paymentMethod: { type: String, enum: ["offline", "none"], default: "offline" },
  customerNote: { type: String, trim: true, maxlength: 1000, default: "" },
}, { timestamps: true });

orderSchema.index({ createdAt: -1 });
export const Order = mongoose.model("Order", orderSchema);
