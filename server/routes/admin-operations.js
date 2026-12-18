import { Router } from "express";
import multer from "multer";
import { HttpError } from "../errors.js";
import { mongoIdSchema, storeContentSchema, updateGallerySchema, updateOrderSchema } from "../validation.js";
import { assertImageFiles } from "../imageValidation.js";

const uploads = multer({ storage: multer.memoryStorage(), limits: { fileSize: 8 * 1024 * 1024, files: 12 }, fileFilter(_req, file, cb) {
  if (!["image/jpeg", "image/png", "image/webp", "image/avif"].includes(file.mimetype)) return cb(new HttpError(400, "Only JPEG, PNG, WebP, and AVIF images are accepted."));
  cb(null, true);
} });
function validId(id) { if (!mongoIdSchema.safeParse(id).success) throw new HttpError(400, "Invalid record identifier."); }

export function createAdminOperationsRouter({ Product, Category, Order, Customer, GalleryItem, StoreContent, requireAdmin, storage }) {
  const router = Router();
  router.use(requireAdmin);
  router.get("/dashboard", async (_req, res) => {
    const [products, categories, orders, customers, lowStock, revenue] = await Promise.all([
      Product.countDocuments(), Category.countDocuments(), Order.countDocuments(), Customer.countDocuments({ isActive: true }),
      Product.countDocuments({ isPublished: true, isSample: { $ne: true }, stockQuantity: { $lte: 3 } }),
      Order.aggregate([{ $match: { paymentStatus: "paid", status: { $ne: "cancelled" } } }, { $group: { _id: null, total: { $sum: "$subtotal" } } }]),
    ]);
    res.json({ products, categories, orders, customers, lowStock, paidRevenue: revenue[0]?.total ?? 0 });
  });
  router.get("/orders", async (req, res) => {
    const q = String(req.query.q ?? "").trim().slice(0, 100);
    const filter = q ? { $or: [{ orderNumber: { $regex: q, $options: "i" } }, { email: { $regex: q, $options: "i" } }, { customerName: { $regex: q, $options: "i" } }] } : {};
    res.json({ items: await Order.find(filter).sort({ createdAt: -1 }).limit(250).lean() });
  });
  router.get("/orders/:id", async (req, res) => {
    validId(req.params.id);
    const order = await Order.findById(req.params.id).lean();
    if (!order) throw new HttpError(404, "Order not found.");
    res.json({ order });
  });
  router.patch("/orders/:id", async (req, res) => {
    validId(req.params.id);
    const parsed = updateOrderSchema.safeParse(req.body);
    if (!parsed.success) throw new HttpError(400, "Choose a valid order or payment status.");
    const order = await Order.findById(req.params.id);
    if (!order) throw new HttpError(404, "Order not found.");
    if (order.status === "cancelled" && parsed.data.status && parsed.data.status !== "cancelled") throw new HttpError(409, "Cancelled orders cannot be reopened. Create a new order request instead.");
    if (parsed.data.paymentStatus === "paid" && order.paymentStatus !== "paid") throw new HttpError(409, "Payment status can only be marked paid after an external payment has been independently verified.");
    const shouldReleaseStock = parsed.data.status === "cancelled" && order.status !== "cancelled";
    Object.assign(order, parsed.data); await order.save();
    if (shouldReleaseStock) await Promise.allSettled(order.items.map((item) => Product.updateOne({ _id: item.productId }, { $inc: { stockQuantity: item.quantity } })));
    res.json({ order });
  });
  router.get("/customers", async (req, res) => {
    const q = String(req.query.q ?? "").trim().slice(0, 100);
    const filter = q ? { $or: [{ name: { $regex: q, $options: "i" } }, { email: { $regex: q, $options: "i" } }, { phone: { $regex: q, $options: "i" } }] } : {};
    const rows = await Customer.find(filter).select("name email phone isActive lastLoginAt createdAt").sort({ createdAt: -1 }).limit(250).lean();
    res.json({ items: rows });
  });
  router.patch("/customers/:id", async (req, res) => {
    validId(req.params.id);
    if (typeof req.body?.isActive !== "boolean" || Object.keys(req.body).length !== 1) throw new HttpError(400, "Provide only an active status.");
    const customer = await Customer.findByIdAndUpdate(req.params.id, { $set: { isActive: req.body.isActive } }, { returnDocument: "after" }).select("name email phone isActive lastLoginAt createdAt");
    if (!customer) throw new HttpError(404, "Customer not found.");
    res.json({ customer });
  });
  router.get("/gallery", async (_req, res) => res.json({ items: await GalleryItem.find().sort({ displayOrder: 1, createdAt: -1 }).limit(250).lean(), storageConfigured: Boolean(storage.configured) }));
  router.post("/gallery", uploads.array("images", 12), async (req, res) => {
    if (!storage.configured) throw new HttpError(503, "Image storage is not configured on the server. Add Cloudinary settings to .env.server.");
    if (!req.files?.length) throw new HttpError(400, "Choose at least one image to upload.");
    assertImageFiles(req.files);
    const created = [];
    try {
      for (const file of req.files) {
        const stored = await storage.upload(file, "gallery");
        created.push(await GalleryItem.create({ ...stored, altText: file.originalname.replace(/\.[^.]+$/, "").slice(0, 240) || "Jewellery gallery image", displayOrder: await GalleryItem.countDocuments() + created.length, isPublished: true }));
      }
    } catch (error) {
      await Promise.allSettled(created.map((item) => storage.remove(item.storageKey)));
      throw error;
    }
    res.status(201).json({ items: created });
  });
  router.patch("/gallery/:id", async (req, res) => {
    validId(req.params.id); const parsed = updateGallerySchema.safeParse(req.body);
    if (!parsed.success) throw new HttpError(400, "Check the gallery fields.");
    const item = await GalleryItem.findByIdAndUpdate(req.params.id, parsed.data, { returnDocument: "after", runValidators: true });
    if (!item) throw new HttpError(404, "Gallery image not found."); res.json({ item });
  });
  router.delete("/gallery/:id", async (req, res) => {
    validId(req.params.id); const item = await GalleryItem.findById(req.params.id);
    if (!item) throw new HttpError(404, "Gallery image not found.");
    if (!item.storageKey.startsWith("external:") && !storage.configured) throw new HttpError(503, "Image storage is not configured.");
    if (!item.storageKey.startsWith("external:")) await storage.remove(item.publicId || item.storageKey);
    await item.deleteOne(); res.status(204).end();
  });
  router.get("/reports/sales", async (req, res) => {
    const since = req.query.since ? new Date(String(req.query.since)) : new Date(Date.now() - 30 * 86400000);
    if (Number.isNaN(since.getTime())) throw new HttpError(400, "Provide a valid report start date.");
    const rows = await Order.aggregate([{ $match: { createdAt: { $gte: since }, paymentStatus: "paid", status: { $ne: "cancelled" } } }, { $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } }, revenue: { $sum: "$subtotal" }, orders: { $sum: 1 } } }, { $sort: { _id: 1 } }]);
    res.json({ since, items: rows });
  });
  router.get("/content", async (_req, res) => res.json({ content: await StoreContent.findOneAndUpdate({ key: "home" }, { $setOnInsert: { key: "home" } }, { returnDocument: "after", upsert: true }) }));
  router.patch("/content", async (req, res) => {
    const parsed = storeContentSchema.safeParse(req.body);
    if (!parsed.success) throw new HttpError(400, "Check the website content fields.");
    const content = await StoreContent.findOneAndUpdate({ key: "home" }, { $set: parsed.data, $setOnInsert: { key: "home" } }, { returnDocument: "after", upsert: true, runValidators: true });
    res.json({ content });
  });
  return router;
}
