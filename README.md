# QueryMind

AI-powered conversational BI platform. Connect a PostgreSQL database, ask questions in plain English, and get generated SQL, interactive charts, and shareable dashboards — powered by Google Gemini.

## Demo

Try it instantly with the pre-seeded ecommerce database (no setup required):

> 600 customers · 80 products · 10,500+ orders spanning 12 months · 8 categories · reviews

Example questions the demo DB can answer:
- *"Top 5 products by total revenue"*
- *"Order count by day for the past 30 days"*
- *"Revenue by category this quarter vs last quarter"*
- *"Customers with more than 10 orders who never left a review"*
- *"Average order value by customer segment"*

## Stack

| Layer | Tech |
|---|---|
| Backend runtime | Bun + Express 5 |
| Database (app) | PostgreSQL via Prisma + PrismaPg |
| Database (queries) | PostgreSQL via `pg` with per-user connection pools |
| AI | Google Gemini 1.5 Pro (`@google/genai`) |
| Frontend | React 19, Vite 8, Tailwind CSS 4, Recharts |
| Auth | JWT in httpOnly cookies (bcryptjs) |
| Validation | Zod |

## Local Development

### Prerequisites
- [Bun](https://bun.sh) ≥ 1.3
- Two PostgreSQL databases (one for app data, one for the demo ecommerce DB — both can be free-tier Neon/Supabase instances)
- A [Gemini API key](https://aistudio.google.com) (free tier is sufficient)

### Backend

```bash
cd backend
cp .env.example .env   # fill in the variables below
bun install
bunx prisma migrate dev --name init
bun run seed           # seed the demo ecommerce DB (~10 500 orders)
bun run dev            # starts on http://localhost:3001
```

### Frontend

```bash
cd frontend
bun install
bun run dev            # starts on http://localhost:5173
```

### Environment Variables

**`backend/.env`**

| Variable | Description |
|---|---|
| `DATABASE_URL` | PostgreSQL URL for app data (users, dashboards, widgets) |
| `DEMO_DATABASE_URL` | PostgreSQL URL where the demo ecommerce DB is seeded |
| `JWT_SECRET` | Secret used to sign session JWTs (any random string) |
| `PORT` | API server port — default `3001` |
| `CLIENT_URL` | Frontend origin for CORS — default `http://localhost:5173` |

**`frontend/.env`** (optional)

| Variable | Description |
|---|---|
| `VITE_API_URL` | Backend base URL — default `http://localhost:3001` |

## Architecture

### Backend (`backend/src/`)

```
index.ts              Express app, route mounting, graceful shutdown
routes/
  auth.ts             POST /signup  /login  /logout  GET /me
  connect.ts          POST /api/connect — test connection, analyze schema, populate cache
  query.ts            POST /api/query  — cache-first schema lookup → Gemini → SQL → execute
  dashboard.ts        CRUD for dashboards + widgets; public /share/:id route
lib/
  pool.ts             PoolManager — per-user pg pools + 10-minute schema cache
  schema-analyzer.ts  SchemaAnalyzer — introspects information_schema, produces prompt string
  queryEngine.ts      runQuery — orchestrates Gemini → safety → execute → retry → chart hint
  gemini.ts           generateSql / fixSql — Gemini 1.5 Pro with exponential-backoff retry
  safety.ts           validateAndSanitize — blocks DML/DDL, enforces LIMIT 500
  jwt.ts / cookie.ts  HS256 JWT (7-day), httpOnly AuthToken cookie
  schema.ts           Zod schemas for all request bodies
middleware/
  authMiddlware.ts    JWT cookie → req.userId for protected routes
db.ts                 Prisma client (PrismaPg adapter)
```

### Key Design Decisions

**Schema caching** — `SchemaAnalyzer.analyze()` makes ~60 PostgreSQL queries (columns, FKs, sample values per table). Results are cached in `PoolManager` for 10 minutes per user. The cache is populated at `/api/connect` and reused on every `/api/query` call; a stale or absent cache entry falls back to a fresh analysis.

**Per-user connection pools** — Each user's custom database gets an isolated `pg.Pool` (max 5 connections). Pools are destroyed on logout. The shared demo pool uses max 10 connections.

**SQL safety layer** — All generated SQL passes through `safety.ts` before execution:
- Must be `SELECT` or `WITH … SELECT` only
- Blocks 14 destructive keywords with word-boundary matching
- Prevents stacked queries (multiple `;`-separated statements)
- Auto-adds or caps `LIMIT` at 500 rows

**Gemini key privacy** — The API key is stored in `localStorage` and injected into every request as `x-gemini-key`. It is never persisted server-side.

**Query retry** — If SQL execution fails, Gemini is asked to fix it once (`fixSql`), the fix is re-validated, and execution is retried. Only one retry is attempted.

**Chart auto-detection** — `inferChartHint()` in `queryEngine.ts` inspects column names and first-row value types: date columns → line, single category + 2+ numerics → grouped bar, single category + 1 numeric (≤6 rows) → pie, all numerics → scatter, otherwise → bar or table.

### Frontend (`frontend/src/`)

```
App.tsx               React Router — public (/login /register /share/:id) + protected routes
context/
  AuthContext.tsx      user, loading, geminiKey (localStorage), login/logout
  DbContext.tsx        dbConfig, schema, schemaStr — set at connect, shared across chat
pages/
  Connect.tsx          Gemini key + DB mode selector → POST /api/connect
  Chat.tsx             Main query interface — message history, SQL viewer, chart switcher,
                       CSV export, save-to-dashboard modal
  Dashboard.tsx        Dashboard list/create/delete, widget cards, share-link copy
  SharedDashboard.tsx  Public read-only dashboard view (no auth)
components/
  ChartRenderer.tsx    Recharts — bar, line, pie, grouped_bar, scatter, table
  ChartTypeSwitcher.tsx  Manual chart type override buttons
  SchemaExplorer.tsx   Collapsible sidebar — tables, columns, types, FK relationships
  ResultsTable.tsx     Fallback table with horizontal scroll
  ProtectedRoute.tsx   Redirects unauthenticated users to /login
lib/
  api.ts               Axios instance — base URL from VITE_API_URL, injects x-gemini-key
  types.ts             Shared TypeScript interfaces
```

## SQL Safety

The platform enforces read-only access through multiple layers:

1. LLM prompt instructs the model to generate only `SELECT` statements
2. `safety.ts` validates the SQL structure before execution (SELECT/WITH only, no DML/DDL keywords, no stacked queries)
3. `SET statement_timeout = 10000` is applied per connection before executing
4. `LIMIT 500` is automatically injected or enforced on every query
