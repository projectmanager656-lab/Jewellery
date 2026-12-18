import { Router } from "express";
import rateLimit from "express-rate-limit";
import jwt from "jsonwebtoken";
import { createRequireCustomer } from "../auth.js";
import { HttpError } from "../errors.js";
import { customerRegistrationSchema, loginSchema } from "../validation.js";

export function createCustomerRouter({ Customer, Order, jwtSecret, cookieName, cookieSecure, cookieMaxAgeMs }) {
  const router = Router();
  const requireCustomer = createRequireCustomer({ Customer, jwtSecret, cookieName });
  const limiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: "draft-8", legacyHeaders: false });
  const cookieOptions = { httpOnly: true, secure: cookieSecure, sameSite: "lax", path: "/api/customer" };

  router.post("/register", limiter, async (req, res) => {
    const parsed = customerRegistrationSchema.safeParse(req.body);
    if (!parsed.success) throw new HttpError(400, "Provide your name, valid email, phone, and a password of at least 12 characters.");
    const input = parsed.data;
    if (await Customer.exists({ email: input.email.toLowerCase() })) throw new HttpError(409, "An account with that email already exists. Sign in instead.");
    const customer = new Customer({ name: input.name, email: input.email, phone: input.phone, isActive: true });
    await customer.setPassword(input.password);
    await customer.save();
    const token = jwt.sign({ role: "customer" }, jwtSecret, { subject: customer.id, expiresIn: "8h", algorithm: "HS256" });
    res.cookie(cookieName, token, { ...cookieOptions, maxAge: cookieMaxAgeMs });
    res.status(201).json({ customer: customer.toSafeJSON() });
  });

  router.post("/login", limiter, async (req, res) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) throw new HttpError(400, "Enter a valid email and password.");
    const customer = await Customer.findOne({ email: parsed.data.email.toLowerCase(), isActive: true }).select("+passwordHash");
    if (!customer || !(await customer.verifyPassword(parsed.data.password))) throw new HttpError(401, "Email or password is incorrect.");
    customer.lastLoginAt = new Date();
    await customer.save();
    const token = jwt.sign({ role: "customer" }, jwtSecret, { subject: customer.id, expiresIn: "8h", algorithm: "HS256" });
    res.cookie(cookieName, token, { ...cookieOptions, maxAge: cookieMaxAgeMs });
    res.json({ customer: customer.toSafeJSON() });
  });

  router.get("/session", requireCustomer, (req, res) => res.json({ customer: req.customer.toSafeJSON() }));
  router.post("/logout", (_req, res) => { res.clearCookie(cookieName, cookieOptions); res.status(204).end(); });
  router.get("/orders", requireCustomer, async (req, res) => {
    const orders = await Order.find({ customerId: req.customer.id }).sort({ createdAt: -1 }).limit(100).lean();
    res.json({ items: orders.map(({ orderNumber, status, paymentStatus, subtotal, items, createdAt }) => ({ orderNumber, status, paymentStatus, subtotal, items, createdAt })) });
  });
  return router;
}
