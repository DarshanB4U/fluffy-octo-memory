import express from "express";
import cors from "cors";
import session from "express-session";
import "dotenv/config";

const app = express();
const PORT = process.env.PORT ?? 3001;

app.use(
  cors({
    origin: process.env.CLIENT_URL ?? "http://localhost:5173",
    credentials: true,
  }),
);
app.use(express.json());
app.use(
  session({
    secret: process.env.SESSION_SECRET ?? "dev-secret",
    resave: false,
    saveUninitialized: false,
    cookie: { secure: false, maxAge: 24 * 60 * 60 * 1000 },
  }),
);

app.get("/health", (_req, res) => res.json({ ok: true, runtime: "bun" }));

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
