import { Router } from "express";
import { randomUUID } from "node:crypto";
import rateLimit from "express-rate-limit";
import { createOptionalCustomer } from "../auth.js";
import { HttpError } from "../errors.js";
import { newsletterSchema, orderSchema } from "../validation.js";

export function createStoreRouter({ Product, Order, NewsletterSubscriber, Customer, jwtSecret, customerCookieName }) {
  const router = Router();
  const optionalCustomer = createOptionalCustomer({ Customer, jwtSecret, cookieName: customerCookieName });
  const newsletterLimit = rateLimit({ windowMs: 60 * 60 * 1000, limit: 5, standardHeaders: "draft-8", legacyHeaders: false });
  router.post("/orders", optionalCustomer, async (req, res) => {
    const parsed = orderSchema.safeParse(req.body);
    if (!parsed.success) throw new HttpError(400, "Check the customer details and items in your order.");
    const input = parsed.data;
    const ids = input.items.map((item) => item.productId);
    if (new Set(ids).size !== ids.length) throw new HttpError(400, "Remove duplicate product rows before placing the order.");
    const products = await Product.find({ _id: { $in: ids }, isPublished: true, isSample: { $ne: true }, availability: true }).lean();
    if (products.length !== ids.length) throw new HttpError(409, "One or more selected products are no longer available.");
    const byId = new Map(products.map((item) => [String(item._id), item]));
    const items = input.items.map((line) => {
      const item = byId.get(line.productId);
      if (line.size && !item.sizes?.includes(line.size)) throw new HttpError(400, `The selected size is unavailable for ${item.name}.`);
      if (item.stockQuantity < line.quantity) throw new HttpError(409, `${item.name} does not have the requested quantity in stock.`);
      const unitPrice = item.discountPrice ?? item.price;
      if (!Number.isFinite(unitPrice)) throw new HttpError(409, `${item.name} requires a confirmed price. Contact the showroom to order.`);
      return { productId: item._id, code: item.productCode, name: item.name, image: item.images?.[0]?.url ?? "", size: line.size, unitPrice, quantity: line.quantity };
    });
    const email = req.customer?.email ?? input.email.toLowerCase();
    const reserved = [];
    let order;
    try {
      for (const item of items) {
        const result = await Product.updateOne({ _id: item.productId, isPublished: true, isSample: { $ne: true }, availability: true, stockQuantity: { $gte: item.quantity } }, { $inc: { stockQuantity: -item.quantity } });
        if (!result.matchedCount) throw new HttpError(409, `${item.name} just became unavailable or sold out. Refresh your bag and try again.`);
        reserved.push(item);
      }
      order = await Order.create({
        orderNumber: `WJ-${new Date().toISOString().slice(0, 10).replaceAll("-", "")}-${randomUUID().slice(0, 8).toUpperCase()}`,
        customerId: req.customer?._id ?? null, customerName: req.customer?.name ?? input.customerName,
        email, phone: req.customer?.phone ?? input.phone, address: input.address, customerNote: input.customerNote,
        items, subtotal: items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0),
        status: "pending", paymentStatus: "unpaid", paymentMethod: "offline",
      });
    } catch (error) {
      await Promise.allSettled(reserved.map((item) => Product.updateOne({ _id: item.productId }, { $inc: { stockQuantity: item.quantity } })));
      throw error;
    }
    res.status(201).json({ order: { orderNumber: order.orderNumber, status: order.status, paymentStatus: order.paymentStatus, subtotal: order.subtotal, items: order.items } });
  });
  router.post("/newsletter", newsletterLimit, async (req, res) => {
    const parsed = newsletterSchema.safeParse(req.body);
    if (!parsed.success) throw new HttpError(400, "Provide a valid email and consent to receive updates.");
    await NewsletterSubscriber.updateOne({ email: parsed.data.email.toLowerCase() }, { $setOnInsert: { email: parsed.data.email.toLowerCase(), consentedAt: new Date() } }, { upsert: true });
    res.status(201).json({ subscribed: true });
  });
  return router;
}
