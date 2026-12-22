import jwt from "jsonwebtoken";

import { config } from "../config.js";
import { User } from "../models/User.js";
import { HttpError } from "./errors.js";

const COOKIE = "shopnest_token";

export const signToken = (user) => jwt.sign({ sub: String(user._id), role: user.role }, config.jwtSecret, { expiresIn: `${config.jwtDays}d` });

export function setAuthCookie(res, user) {
  res.cookie(COOKIE, signToken(user), {
    httpOnly: true, sameSite: "lax", secure: config.isProd, maxAge: config.jwtDays * 86400 * 1000, path: "/",
  });
}
export const clearAuthCookie = (res) => res.clearCookie(COOKIE, { path: "/" });

/** Attaches req.user when a valid cookie (or Bearer token) is present. Never rejects. */
export async function authenticate(req, _res, next) {
  const bearer = req.headers.authorization?.startsWith("Bearer ") ? req.headers.authorization.slice(7) : null;
  const token = req.cookies?.[COOKIE] || bearer;
  if (token) {
    try {
      const { sub } = jwt.verify(token, config.jwtSecret);
      req.user = await User.findById(sub);   // always re-read: role changes / deletions apply immediately
    } catch { /* invalid or expired: treat as signed out */ }
  }
  next();
}
export const requireAuth = (req, _res, next) => (req.user ? next() : next(new HttpError(401, "Please sign in")));
export const requireAdmin = (req, _res, next) =>
  !req.user ? next(new HttpError(401, "Please sign in")) : req.user.role !== "admin" ? next(new HttpError(403, "Admins only")) : next();
