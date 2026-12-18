import { z } from "zod";

const productShape = {
  categoryId: z.string().regex(/^[a-f\d]{24}$/i, "Choose a valid category."),
  code: z.string().trim().min(1).max(80),
  name: z.string().trim().min(1).max(180),
  description: z.string().trim().max(5000).default(""),
  price: z.number().finite().nonnegative().nullable().default(null),
  discountPrice: z.number().finite().nonnegative().nullable().default(null),
  currency: z.string().trim().length(3).default("INR"),
  material: z.string().trim().max(180).default(""),
  purity: z.string().trim().max(100).default(""),
  weight: z.string().trim().max(100).default(""),
  gemstone: z.string().trim().max(180).default(""),
  sizes: z.array(z.string().trim().min(1).max(80)).max(40).default([]),
  stockQuantity: z.number().int().nonnegative().default(0),
  isSample: z.boolean().default(false),
  availability: z.boolean().default(true),
  isPublished: z.boolean().default(false),
  isFeatured: z.boolean().default(false),
  isNewArrival: z.boolean().default(false),
  isBestseller: z.boolean().default(false),
};

export const createProductSchema = z.object(productShape).strict();
export const updateProductSchema = z.object(
  Object.fromEntries(
    Object.entries(productShape).map(([key, schema]) => [key, schema.optional()]),
  ),
).strict().refine((value) => Object.keys(value).length > 0, "Provide at least one product field to update.");

export const categorySchema = z.object({
  slug: z.string().trim().min(1).max(80).regex(/^[A-Za-z0-9][A-Za-z0-9_-]*$/),
  name: z.string().trim().min(1).max(120),
  sortOrder: z.number().int().nonnegative().default(0),
}).strict();

export const updateCategorySchema = categorySchema.partial().strict().refine(
  (value) => Object.keys(value).length > 0,
  "Provide at least one category field to update.",
);

export const loginSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(200),
}).strict();

export const mongoIdSchema = z.string().regex(/^[a-f\d]{24}$/i);

export const customerRegistrationSchema = z.object({
  name: z.string().trim().min(2).max(160),
  email: z.string().trim().email().max(254),
  phone: z.string().trim().min(7).max(40),
  password: z.string().min(12).max(200),
}).strict();

export const orderSchema = z.object({
  customerName: z.string().trim().min(2).max(160),
  email: z.string().trim().email().max(254),
  phone: z.string().trim().min(7).max(40),
  address: z.string().trim().max(1000).default(""),
  customerNote: z.string().trim().max(1000).default(""),
  items: z.array(z.object({
    productId: mongoIdSchema,
    quantity: z.number().int().min(1).max(20),
    size: z.string().trim().max(80).default(""),
  }).strict()).min(1).max(40),
}).strict();

export const updateOrderSchema = z.object({
  status: z.enum(["pending", "confirmed", "processing", "ready", "completed", "cancelled"]).optional(),
  paymentStatus: z.enum(["unpaid", "paid", "refunded"]).optional(),
}).strict().refine((value) => Object.keys(value).length > 0);

export const updateGallerySchema = z.object({
  altText: z.string().trim().min(1).max(240).optional(),
  caption: z.string().trim().max(240).optional(),
  displayOrder: z.number().int().nonnegative().optional(),
  isPublished: z.boolean().optional(),
}).strict().refine((value) => Object.keys(value).length > 0);

export const storeContentSchema = z.object({
  announcement: z.string().trim().max(180).optional(),
  heroEyebrow: z.string().trim().max(120).optional(),
  heroTitle: z.string().trim().max(180).optional(),
  heroDescription: z.string().trim().max(500).optional(),
  heroImage: z.string().trim().max(2048).optional(),
  newsletterTitle: z.string().trim().max(140).optional(),
  newsletterDescription: z.string().trim().max(300).optional(),
}).strict().refine((value) => Object.keys(value).length > 0);

export const newsletterSchema = z.object({
  email: z.string().trim().email().max(254),
  consent: z.literal(true),
}).strict();
