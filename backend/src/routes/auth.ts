import { Router } from "express";
import { loginSchema, signupSchema } from "../lib/schema.js";
import bcrypt from "bcryptjs";
import { signToken, verifyToken } from "../lib/jwt.js";
import { COOKIE_NAME, MAX_AGE } from "../lib/cookie.js";
import { poolManager } from "../lib/pool.js";
import { prisma } from "../db.js";

export const authRouter = Router();

authRouter.post("/signup", async (req, res) => {
  const { data, success } = signupSchema.safeParse(req.body);
  if (!success) {
    return res.status(400).json({
      success: false,
      data: null,
      error: "Invalid request body",
    });
  }

  const existing = await prisma.user.findFirst({ where: { email: data.email } });
  if (existing) {
    return res.status(409).json({
      success: false,
      data: null,
      error: "An account with this email already exists",
    });
  }

  const passwordHash = await bcrypt.hash(data.password, 10);
  await prisma.user.create({
    data: { email: data.email, name: data.name, password: passwordHash },
  });

  console.log(`New user signed up: ${data.email}`);
  return res.status(201).json({ success: true, data: { message: "Account created" }, error: null });
});

authRouter.post("/login", async (req, res) => {
  const { data, success } = loginSchema.safeParse(req.body);
  if (!success) {
    return res.status(400).json({
      success: false,
      data: null,
      error: "Invalid request body",
    });
  }

  const user = await prisma.user.findFirst({ where: { email: data.email } });
  if (!user) {
    return res.status(401).json({ success: false, data: null, error: "Invalid email or password" });
  }

  const passwordMatch = await bcrypt.compare(data.password, user.password);
  if (!passwordMatch) {
    return res.status(401).json({ success: false, data: null, error: "Invalid email or password" });
  }

  const token = signToken({ userId: user.id, name: user.name });
  console.log(`User logged in: ${user.email}`);
  return res
    .cookie(COOKIE_NAME, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
      maxAge: MAX_AGE * 1000,
      path: "/",
    })
    .status(200)
    .json({
      success: true,
      data: { id: user.id, name: user.name, email: user.email },
      error: null,
    });
});

authRouter.post("/logout", async (req, res) => {
  const token = req.cookies?.[COOKIE_NAME];
  if (token) {
    try {
      const payload = verifyToken(token);
      await poolManager.destroyUserPool(payload.userId);
    } catch {
    }
  }

  res.clearCookie(COOKIE_NAME, {
    path: "/",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
  });
  return res.status(200).json({ success: true, data: null, error: null });
});

authRouter.get("/me", async (req, res) => {
  const token = req.cookies?.[COOKIE_NAME];
  if (!token) {
    return res.status(401).json({ success: false, data: null, error: "Not authenticated" });
  }

  try {
    const payload = verifyToken(token);
    const user = await prisma.user.findUnique({
      where: { id: payload.userId },
      select: { id: true, name: true, email: true },
    });

    if (!user) {
      return res.status(401).json({ success: false, data: null, error: "User not found" });
    }

    return res.status(200).json({ success: true, data: user, error: null });
  } catch {
    return res.status(401).json({ success: false, data: null, error: "Session expired" });
  }
});
