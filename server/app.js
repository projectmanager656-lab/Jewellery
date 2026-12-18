import express from "express";
import mongoose from "mongoose";
import cookieParser from "cookie-parser";
import cors from "cors";
import helmet from "helmet";
import { createRequireAdmin, enforceBrowserOrigin } from "./auth.js";
import { config } from "./config.js";
import { errorHandler, notFound } from "./errors.js";
import { AdminUser } from "./models/AdminUser.js";
import { Category } from "./models/Category.js";
import { Product } from "./models/Product.js";
import { Customer } from "./models/Customer.js";
import { Order } from "./models/Order.js";
import { GalleryItem } from "./models/GalleryItem.js";
import { StoreContent } from "./models/StoreContent.js";
import { NewsletterSubscriber } from "./models/NewsletterSubscriber.js";
import { createAdminRouter } from "./routes/admin.js";
import { createAuthRouter } from "./routes/auth.js";
import { createCatalogueRouter } from "./routes/catalogue.js";
import { createCustomerRouter } from "./routes/customer.js";
import { createStoreRouter } from "./routes/store.js";
import { createAdminOperationsRouter } from "./routes/admin-operations.js";
import { cloudinaryStorage } from "./storage/cloudinary.js";

export function createApp({
  ProductModel = Product,
  CategoryModel = Category,
  CustomerModel = Customer,
  OrderModel = Order,
  GalleryItemModel = GalleryItem,
  StoreContentModel = StoreContent,
  NewsletterSubscriberModel = NewsletterSubscriber,
  AdminUserModel = AdminUser,
  storage = cloudinaryStorage,
  jwtSecret = config.JWT_SECRET,
  cookieName = config.cookieName,
  cookieSecure = config.cookieSecure,
  cookieMaxAgeMs = config.cookieMaxAgeMs,
  customerCookieName = config.customerCookieName,
  clientOrigin = config.CLIENT_ORIGIN,
} = {}) {
  const app = express();
  app.disable("x-powered-by");
  app.use(helmet());
  app.use(cors({ origin: clientOrigin, credentials: true }));
  app.use(express.json({ limit: "100kb" }));
  app.use(cookieParser());
  app.use("/api", enforceBrowserOrigin(clientOrigin));

  app.get("/api/health", (_req, res) => {
    const databaseConnected = mongoose.connection.readyState === 1;
    res.status(databaseConnected ? 200 : 503).json({ status: databaseConnected ? "ok" : "degraded", database: databaseConnected ? "connected" : "disconnected" });
  });
  app.use("/api/auth", createAuthRouter({
    AdminUser: AdminUserModel,
    jwtSecret,
    cookieName,
    cookieSecure,
    cookieMaxAgeMs,
  }));
  app.use("/api", createCatalogueRouter({ Product: ProductModel, Category: CategoryModel }));
  app.use("/api/customer", createCustomerRouter({ Customer: CustomerModel, Order: OrderModel, jwtSecret, cookieName: customerCookieName, cookieSecure, cookieMaxAgeMs }));
  app.use("/api", createStoreRouter({ Product: ProductModel, Order: OrderModel, NewsletterSubscriber: NewsletterSubscriberModel, Customer: CustomerModel, jwtSecret, customerCookieName }));
  const requireAdmin = createRequireAdmin({ AdminUser: AdminUserModel, jwtSecret, cookieName });
  app.use("/api/admin", createAdminRouter({
    Product: ProductModel,
    Category: CategoryModel,
    requireAdmin,
    storage,
  }));
  app.use("/api/admin", createAdminOperationsRouter({ Product: ProductModel, Category: CategoryModel, Order: OrderModel, Customer: CustomerModel, GalleryItem: GalleryItemModel, StoreContent: StoreContentModel, requireAdmin, storage }));
  app.get("/api/gallery", async (_req, res, next) => {
    try { res.json({ items: await GalleryItemModel.find({ isPublished: true }).sort({ displayOrder: 1 }).limit(100).lean() }); }
    catch (error) { next(error); }
  });
  app.get("/api/site-content", async (_req, res, next) => {
    try { const content = await StoreContentModel.findOne({ key: "home" }).lean(); res.json({ content }); }
    catch (error) { next(error); }
  });
  app.use(notFound);
  app.use(errorHandler);
  return app;
}
