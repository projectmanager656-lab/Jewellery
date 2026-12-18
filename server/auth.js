import jwt from "jsonwebtoken";
import { HttpError } from "./errors.js";

export function createRequireAdmin({ AdminUser, jwtSecret, cookieName }) {
  return async function requireAdmin(req, _res, next) {
    let claims;
    try {
      const token = req.cookies?.[cookieName];
      if (!token) throw new HttpError(401, "Admin sign-in required.");
      claims = jwt.verify(token, jwtSecret, { algorithms: ["HS256"] });
      if (typeof claims !== "object" || typeof claims.sub !== "string") {
        throw new HttpError(401, "Invalid admin session.");
      }
    } catch (error) {
      if (error instanceof HttpError) return next(error);
      return next(new HttpError(401, "Admin session is invalid or expired."));
    }
    try {
      const admin = await AdminUser.findOne({ _id: claims.sub, isActive: true, role: "admin" });
      if (!admin) throw new HttpError(401, "Admin session is no longer valid.");
      req.admin = admin;
      next();
    } catch (error) {
      next(error);
    }
  };
}

export function createRequireCustomer({ Customer, jwtSecret, cookieName }) {
  return async function requireCustomer(req, _res, next) {
    try {
      const token = req.cookies?.[cookieName];
      if (!token) throw new HttpError(401, "Customer sign-in required.");
      const claims = jwt.verify(token, jwtSecret, { algorithms: ["HS256"] });
      if (typeof claims !== "object" || typeof claims.sub !== "string" || claims.role !== "customer") {
        throw new HttpError(401, "Invalid customer session.");
      }
      const customer = await Customer.findOne({ _id: claims.sub, isActive: true });
      if (!customer) throw new HttpError(401, "Customer session is no longer valid.");
      req.customer = customer;
      next();
    } catch (error) {
      next(error instanceof HttpError ? error : new HttpError(401, "Customer session is invalid or expired."));
    }
  };
}

export function createOptionalCustomer({ Customer, jwtSecret, cookieName }) {
  const requireCustomer = createRequireCustomer({ Customer, jwtSecret, cookieName });
  return function optionalCustomer(req, res, next) {
    if (!req.cookies?.[cookieName]) return next();
    return requireCustomer(req, res, next);
  };
}

export function enforceBrowserOrigin(clientOrigin) {
  return function checkOrigin(req, _res, next) {
    if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
    if (req.get("origin") !== clientOrigin) {
      return next(new HttpError(403, "Request origin is not allowed."));
    }
    next();
  };
}
