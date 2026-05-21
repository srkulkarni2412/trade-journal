# TODO

Tracks what is done and what remains. Work through phases in order.
See ARCHITECTURE.md for full design details, schema SQL, and setup instructions.

---

## Phase 0 — Scaffold [DONE]

- [x] Vite + React + TypeScript project
- [x] Tailwind CSS v4 (via `@tailwindcss/vite`)
- [x] Recharts, date-fns, Zustand installed
- [x] Vitest + jsdom configured
- [x] React Router v7 set up with all 7 routes

---

## Phase 1 — Calculation engine [DONE]

- [x] `src/engine/types.ts` — all domain types
- [x] `src/engine/engine.ts` — pure calculation functions (trading calendar, block plans, daily journal, stats, equity curve, monthly summary)
- [x] `src/engine/engine.test.ts` — 42 Vitest tests with known-good regression values
- [x] `src/utils/format.ts` — INR/percent/points formatters

> Note: Block 1 actual profit with sample trades is 3,300 (not 4,300 as in roadmap — roadmap was inconsistent). Engine and tests use the correct value.

---

## Phase 2 — Trades UI [DONE]

- [x] Trade entry form (buyDate, sellDate, option, script, qty, buy, sell, setup, notes)
- [x] Trade table with Points and P&L auto-calculated
- [x] Edit and delete trades inline
- [x] Zustand store with localStorage `persist` middleware

---

## Phase 3 — Journal UI [DONE]

- [x] Daily grid: Section 1 (Planned), Section 2 (Trade Plan), Section 3 (Actual)
- [x] Rules-followed toggle per day

---

## Phase 4 — Dashboard, Stats, Capital Plan [DONE]

- [x] Dashboard: 5 summary cards + equity curve + recent trades table
- [x] Stats page: returns + consistency sections
- [x] Capital Plan page: block table (planned vs actual)

---

## Phase 5 — Charts & Monthly [DONE]

- [x] Equity curve chart (Recharts LineChart, planned + actual lines)
- [x] Monthly summary table

---

## Phase 6 — Settings & Polish [DONE]

- [x] Settings page: all assumptions editable
- [x] JSON export / import
- [x] Reset to defaults
- [x] Empty-state message on Dashboard

---

## Phase 7 — Backend + Database [NOT STARTED]

**Read ARCHITECTURE.md section 8 for exact setup commands.**

### 7.1 — Local environment setup

- [ ] Install PostgreSQL 17 via Homebrew (`brew install postgresql@17`)
- [ ] Start the service (`brew services start postgresql@17`)
- [ ] Create the database (`createdb trade_journal`)
- [ ] Install NestJS CLI globally (`npm install -g @nestjs/cli`)

### 7.2 — Scaffold NestJS backend

- [ ] Run `nest new api --package-manager npm --skip-git` inside the repo root
- [ ] Install dependencies: `npm install pg @nestjs/config class-validator class-transformer`
- [ ] Install dev deps: `npm install -D @types/pg`
- [ ] Create `api/.env` with `DATABASE_URL=postgres://localhost:5432/trade_journal` and `PORT=3000`
- [ ] Enable global `ValidationPipe` in `main.ts`
- [ ] Set up CORS in `main.ts` to allow `http://localhost:5173`

### 7.3 — Database migrations

Run each file in order. SQL is in ARCHITECTURE.md section 3 (copy to `api/src/database/migrations/`).

- [ ] `001_create_users.sql`
- [ ] `002_create_settings.sql`
- [ ] `003_create_strategies.sql` (includes seed data for default strategies)
- [ ] `004_create_trades.sql`
- [ ] `005_create_journal_entries.sql`
- [ ] `006_create_tags.sql`
- [ ] RLS policies (permissive — ARCHITECTURE.md section 3)
- [ ] Wire `migration-runner.ts` to auto-run migrations on `nest start`

### 7.4 — Database module

- [ ] `api/src/database/database.module.ts` — provides a `pg.Pool` as a NestJS provider
- [ ] `api/src/common/types/db-row.types.ts` — TypeScript types mirroring DB columns (snake_case)
- [ ] `api/src/common/interceptors/transform.interceptor.ts` — maps snake_case → camelCase on every response

### 7.5 — Trades module

- [ ] `trades.service.ts` — `findAll(filters)`, `findOne(id)`, `create(dto)`, `update(id, dto)`, `delete(id)`
- [ ] `trades.controller.ts` — `GET /trades`, `POST /trades`, `GET /trades/:id`, `PATCH /trades/:id`, `DELETE /trades/:id`
- [ ] `create-trade.dto.ts` + `update-trade.dto.ts` with class-validator decorators
- [ ] `trade-filters.dto.ts` — `?from=`, `?to=`, `?instrument=` query params

### 7.6 — Settings module

- [ ] `settings.service.ts` — `get()`, `upsert(dto)` (one row per user)
- [ ] `settings.controller.ts` — `GET /settings`, `PATCH /settings`
- [ ] `update-settings.dto.ts`

### 7.7 — Journal module

- [ ] `journal.service.ts` — `findAll()`, `findByDate(date)`, `upsert(date, dto)`
- [ ] `journal.controller.ts` — `GET /journal`, `GET /journal/:date`, `PUT /journal/:date`
- [ ] `upsert-journal.dto.ts`

### 7.8 — Analytics module

- [ ] `analytics.service.ts` — fetches data from trades + journal services, feeds into engine functions, returns computed results
- [ ] `analytics.controller.ts`:
  - `GET /analytics/dashboard`
  - `GET /analytics/equity-curve`
  - `GET /analytics/stats`
  - `GET /analytics/monthly`
  - `GET /analytics/capital-plan`

### 7.9 — Strategies module

- [ ] `strategies.service.ts` — CRUD + protect delete if trades reference it
- [ ] `strategies.controller.ts` — `GET`, `POST`, `PATCH /:id`, `DELETE /:id`

### 7.10 — Auth module (stub only — implement in Phase 9)

- [ ] Create empty `auth.module.ts` and `auth.controller.ts` with TODO stubs
- [ ] Add `jwt.guard.ts` stub that currently passes all requests through

---

## Phase 8 — Extended trade model [NOT STARTED]

After the backend is working end-to-end with the current lean trade model.

### 8.1 — Frontend trade type update (`src/engine/types.ts`)

- [ ] Rename `option` → `optionType`, add `'Fut'` as valid value
- [ ] Rename `script` → `instrument`, add `contract?: string`
- [ ] Add `strike?: number`, `expiryDate?: string`
- [ ] Add `entryTime?: string`, `exitTime?: string`
- [ ] Add charges: `brokerage`, `stt`, `exchangeFee`, `gst`, `stampDuty`, `slippage` (all number, default 0)
- [ ] Add risk: `stopLoss?: number`, `targetPrice?: number`
- [ ] Add psychology: `emotionBefore?`, `emotionAfter?`, `confidence?`, `mistakeCategory?`
- [ ] Add media: `screenshotUrl?`, `tradingviewUrl?`

### 8.2 — Engine updates (`src/engine/engine.ts`)

- [ ] `totalCharges(t)` = sum of all charge fields
- [ ] `netPnl(t)` = `tradeValue(t) - totalCharges(t)`
- [ ] `rMultiple(t)` = `tradePoints(t) / (t.buyPrice - t.stopLoss)` (guard for null/zero)
- [ ] Update `computeStats` to expose avg charges, profit factor, avg R-multiple
- [ ] Update tests for new derived fields

### 8.3 — Trades UI update (`src/pages/Trades.tsx`)

- [ ] Add Charges section to form (collapsible — don't clutter the default view)
- [ ] Add Risk section (stop loss, target price, auto-calc R:R ratio on form)
- [ ] Add Psychology section (emotion dropdowns, confidence stars, mistake category)
- [ ] Add entry/exit time pickers
- [ ] Show net P&L (after charges) as the primary column in the table
- [ ] Show gross P&L as secondary

### 8.4 — Dashboard update

- [ ] Show net P&L as the primary "Actual" card
- [ ] Add total charges card or sub-label

---

## Phase 9 — Authentication [NOT STARTED]

- [ ] Install `@nestjs/passport`, `passport-jwt`, `passport-google-oauth20`, `bcrypt`
- [ ] Implement `POST /auth/register` and `POST /auth/login` (email + password)
- [ ] JWT access token (15 min) + refresh token (7 days)
- [ ] `GET /auth/me` returns current user
- [ ] Replace `jwt.guard.ts` stub with real implementation
- [ ] Apply `JwtGuard` to all routes
- [ ] Update RLS policies in Postgres from permissive → `user_id = auth.uid()`
- [ ] Add login/logout UI to the frontend (Settings page or dedicated AuthPage)
- [ ] On login: store JWT in `httpOnly` cookie (not localStorage — XSS safe)

---

## Phase 10 — Data migration helper [NOT STARTED]

One-time migration of localStorage data to Postgres after backend is live.

- [ ] `POST /api/v1/migrate` endpoint in the backend — accepts full AppState JSON, inserts into DB
- [ ] Frontend: on startup detect `localStorage.getItem('trade-journal')` with existing trades
- [ ] Show one-time migration banner if localStorage data found
- [ ] On confirm: POST to `/migrate`, then clear localStorage, refetch from API
- [ ] Persist `migrated: true` in localStorage so banner never reappears

---

## Phase 11 — Cloud deployment [NOT STARTED]

- [ ] Create free Supabase project (supabase.com)
- [ ] Run migration SQL files in Supabase SQL editor
- [ ] Update `api/.env` with Supabase `DATABASE_URL`
- [ ] Deploy frontend to Vercel (`vercel deploy` from `trade-journal/`)
- [ ] Deploy backend to Railway or Render
- [ ] Set `VITE_API_URL` env var in Vercel to point to deployed backend

---

## Backlog / future phases

- [ ] **Phase 12** — Dark mode (Tailwind `dark:` classes, store preference in settings)
- [ ] **Phase 13** — Calendar heatmap view (per-day P&L colour grid)
- [ ] **Phase 14** — PDF / Excel reports (`pdfmake` or `exceljs` in backend)
- [ ] **Phase 15** — AI coaching layer (Claude API — detect emotional patterns, summarise sessions)
- [ ] **Phase 16** — Broker sync (Zerodha Kite Connect, Upstox API)
- [ ] **Phase 17** — Mobile app (React Native, same Supabase backend)
- [ ] **Phase 18** — Screenshot uploads (S3 or Supabase Storage — `screenshot_url` column already in schema)
- [ ] Instrument P&L breakdown (NIFTY vs BANKNIFTY vs APOLLOHOSP)
- [ ] Setup/strategy win-rate breakdown
- [ ] Time-of-day analysis (entry_time + exit_time visualisation)
- [ ] Profit factor and expectancy on Stats page
- [ ] Win/loss bar chart per month
