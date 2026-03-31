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
      if (process.env.NODE_ENV !== "production") return callback(null, true);
      return callback(new Error("Not allowed by CORS"), false);
    },
    credentials: true,
  }),
);

app.set("trust proxy", 1);
app.use(express.json());
app.use(cookieParser());

app.get("/health", (_req, res) => res.json({ ok: true }));
app.use("/api/auth", authRouter);
app.use("/api/dashboard/share", publicDashboardRouter);

app.use("/api/connect", authMiddleware, connectRouter);
app.use("/api/query", authMiddleware, queryRouter);
app.use("/api/dashboard", authMiddleware, dashboardRouter);

process.on("SIGTERM", async () => {
  console.log("Shutting down gracefully...");
  await poolManager.destroyAll();
  process.exit(0);
});

app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
  console.error("Something went wrong:", err.message);
  res.status(err.status || 500).json({
    success: false,
    data: null,
    error: "A database or server error occurred. Please try again."
  });
});

app.listen(PORT, () => {
  console.log(`Server is up on http://localhost:${PORT}`);
  console.log(`Accepting requests from: ${process.env.CLIENT_URL || "any origin (dev mode)"}`);
});
