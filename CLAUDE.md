# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

**QueryMind** — an AI-powered SQL query builder. Users connect their PostgreSQL database (or a demo DB), ask natural language questions, and get generated SQL, results, and visualizations. Dashboards can be saved and shared publicly.

## Commands

### Backend (runs on port 3001)
```bash
cd backend
bun run dev       # Watch mode development
bun run start     # Production start
bun run seed      # Seed demo database
bun run build     # Build to dist/
bunx prisma migrate dev    # Run migrations
bunx prisma generate       # Regenerate Prisma client
```

### Frontend (runs on port 5173)
```bash
cd frontend
bun run dev       # Vite dev server
bun run build     # tsc -b && vite build
bun run lint      # ESLint
bun run preview   # Preview production build
```

### Environment
- Backend: `backend/.env` requires `DATABASE_URL`, `DEMO_DATABASE_URL`, `JWT_SECRET`, `PORT`, `CLIENT_URL`
- Frontend: `VITE_API_URL` (defaults to `http://localhost:3001`)

## Architecture

### Backend (`backend/src/`)

**Entry point** — `index.ts` sets up Express on port 3001. Public routes: `/api/auth`, `/api/dashboard/share`. Auth-protected routes: `/api/connect`, `/api/query`, `/api/dashboard`.

**Route handlers** (`routes/`):
- `auth.ts` — signup/login/logout/me with JWT cookies
- `connect.ts` — validates DB connection string, runs schema introspection, returns schema for frontend
- `query.ts` — takes natural language question + Gemini API key (via `x-gemini-key` header), generates SQL, executes it, returns results with chart hints
- `dashboard.ts` — CRUD for dashboards and widgets; public share route

**Business logic** (`lib/`):
- `pool.ts` — `PoolManager` maintains per-user pg connection pools; detects SSL needs for cloud DBs (Neon, Supabase, Railway, Render, AWS)
- `queryEngine.ts` — orchestrates SQL generation → validation → execution → retry on failure; infers chart type from result shape
- `gemini.ts` — wraps `@google/genai` (model: `gemini-1.5-pro`, temp: 0.1); strips code fences from responses; retries with exponential backoff
- `safety.ts` — blocks destructive keywords; enforces SELECT-only; auto-caps LIMIT at 500
- `schema-analyzer.ts` — introspects PostgreSQL `information_schema`; extracts tables/columns/FK/row counts/sample values; formats as LLM prompt
- `jwt.ts` / `cookie.ts` — HS256 JWT, 7-day expiry, httpOnly cookie named `AuthToken`

**Database** — Prisma with PrismaPg adapter. Models: `User → Dashboard → Widget` (all cascade on delete). Schema at `prisma/schema.prisma`.

### Frontend (`frontend/src/`)

**Routing** (`App.tsx`) — React Router 7. Public: `/login`, `/register`, `/share/:id`. Protected (requires auth + DB connection): `/connect`, `/chat`, `/dashboard`.

**Global state** (two React contexts):
- `AuthContext` — user, loading, geminiKey (persisted to localStorage)
- `DbContext` — dbConfig (mode + connection string), schema object, schemaStr

**Pages** (`pages/`):
- `Connect.tsx` — Gemini API key input + DB connection (demo vs custom connection string)
- `Chat.tsx` — main interface; sends question with conversation history (last 6 turns); renders SQL + results + charts; modal to save to dashboard
- `Dashboard.tsx` — list/create/delete dashboards; manage widgets; copy share link
- `SharedDashboard.tsx` — public read-only view (no auth)

**Components** (`components/`):
- `ChartRenderer.tsx` — Recharts-based; supports bar, line, pie, grouped_bar, scatter, table
- `SchemaExplorer.tsx` — collapsible sidebar showing tables/columns/FK

**API client** (`lib/api.ts`) — Axios with credentials; request interceptor auto-injects `x-gemini-key` from localStorage.

## Key Design Decisions

- **Gemini key is client-side only** — stored in localStorage, sent directly in request headers; never stored on the server
- **Per-user connection pools** — each user gets isolated pg pool for their connected DB; destroyed on logout
- **SQL safety layer** — all generated SQL goes through `safety.ts` before execution; LIMIT 500 is enforced automatically
- **Query retry** — if execution fails, Gemini is asked to fix the SQL once before returning an error
- **Demo mode** — connects to a shared Neon demo DB (read-only operations still enforced by safety layer)
