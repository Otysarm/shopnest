import bcrypt from "bcryptjs";
import { Router } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";

import { clearAuthCookie, requireAuth, setAuthCookie } from "../lib/auth.js";
import { HttpError } from "../lib/errors.js";
import { User } from "../models/User.js";

const router = Router();
const limiter = rateLimit({ windowMs: 15 * 60_000, limit: 30, standardHeaders: "draft-8", legacyHeaders: false, skip: () => process.env.NODE_ENV === "test" });
const pub = (u) => ({ id: String(u._id), email: u.email, name: u.name, role: u.role });

const registerSchema = z.object({ name: z.string().trim().min(1).max(100), email: z.string().trim().email().max(254), password: z.string().min(8).max(72) });
const loginSchema = z.object({ email: z.string().trim().email(), password: z.string().min(1).max(72) });

router.post("/register", limiter, async (req, res) => {
  const { name, email, password } = registerSchema.parse(req.body);
  if (await User.exists({ email: email.toLowerCase() })) throw new HttpError(409, "An account with this email already exists");
  const user = await User.create({ name, email, passwordHash: await bcrypt.hash(password, 10) });
  setAuthCookie(res, user);
  res.status(201).json({ user: pub(user) });
});

router.post("/login", limiter, async (req, res) => {
  const { email, password } = loginSchema.parse(req.body);
  const user = await User.findOne({ email: email.toLowerCase() }).select("+passwordHash");
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) throw new HttpError(401, "Incorrect email or password");
  setAuthCookie(res, user);
  res.json({ user: pub(user) });
});

router.post("/logout", (_req, res) => { clearAuthCookie(res); res.status(204).end(); });
router.get("/me", (req, res) => res.json({ user: req.user ? pub(req.user) : null }));
router.get("/me/strict", requireAuth, (req, res) => res.json({ user: pub(req.user) }));

export default router;
