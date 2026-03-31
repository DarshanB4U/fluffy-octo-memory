import { verifyToken } from "../lib/jwt";
import { COOKIE_NAME } from "../lib/cookie";
import type { NextFunction, Request, Response } from "express";

export function authMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const token = req.cookies?.[COOKIE_NAME];

  if (!token) {
    return res.status(401).json({
      success: false,
      data: null,
      error: "Not authenticated",
    });
  }

  try {
    const payload = verifyToken(token);
    req.userId = payload.userId;
    next();
  } catch {
    return res.status(401).json({
      success: false,
      data: null,
      error: "Session expired — please log in again",
    });
  }
}
