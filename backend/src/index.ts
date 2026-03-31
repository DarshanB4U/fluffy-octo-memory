import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import "dotenv/config";

import { authMiddleware } from "./middleware/authMiddlware.js";
import { authRouter } from "./routes/auth.js";
import { connectRouter } from "./routes/connect.js";
import queryRouter from "./routes/query.js";
import dashboardRouter, { publicDashboardRouter } from "./routes/dashboard.js";
import { poolManager } from "./lib/pool.js";
import { hasDatabaseUrl } from "./db.js";

const app = express();
const PORT = process.env.PORT ?? 3001;

if (!hasDatabaseUrl()) {
  console.warn("Warning: DATABASE_URL is not set. Auth and dashboard routes will fail until backend/.env is configured.");
}

app.use(
  cors({
    origin: function (origin, callback) {
      if (!origin) return callback(null, true);
      const allowed = process.env.CLIENT_URL;
      if (allowed && origin === allowed) return callback(null, true);
      // In development, allow any origin
      if (process.env.NODE_ENV !== "production") return callback(null, true);
      return callback(new Error("Not allowed by CORS"), false);
    },
    credentials: true,
  }),
);

app.set("trust proxy", 1);
app.use(express.json());
app.use(cookieParser());

// ── Public routes (no auth) ───────────────────────────────────────────────────
app.get("/health", (_req, res) => res.json({ ok: true }));
app.use("/api/auth", authRouter);
app.use("/api/dashboard/share", publicDashboardRouter);

// ── Protected routes ──────────────────────────────────────────────────────────
app.use("/api/connect", authMiddleware, connectRouter);
app.use("/api/query", authMiddleware, queryRouter);
app.use("/api/dashboard", authMiddleware, dashboardRouter);

// ── Graceful shutdown ─────────────────────────────────────────────────────────
process.on("SIGTERM", async () => {
  await poolManager.destroyAll();
  process.exit(0);
});

// ── Global Error Handler ──────────────────────────────────────────────────────
app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
  console.error("Express Error:", err.message);
  res.status(err.status || 500).json({
    success: false,
    data: null,
    error: "A database or server error occurred. Please try again."
  });
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
