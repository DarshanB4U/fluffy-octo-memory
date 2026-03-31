import { type Response, type Request } from "express";

export const COOKIE_NAME = "AuthToken";
export const MAX_AGE = 60 * 60 * 24 * 7; // 7 days

export function getTokenFromCookie(req: Request): string | null {
  return req.cookies?.[COOKIE_NAME] ?? null;
}
