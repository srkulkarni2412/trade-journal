# Trade Journal — Architecture & Implementation Guide

This document is written for a fresh Claude instance on a new machine.
Read this entire file before writing any code. It captures every decision
made so far, the full target architecture, the exact database schema, and
the step-by-step build order.

---

## 1. What already exists (do not rebuild)

The React frontend is complete and working. Run it with:

```bash
cd /path/to/trade-journal
npm install
npm run dev        # http://localhost:5173
npm test           # 42 passing Vitest tests
```

### What is built

| File / folder | What it does |
|---|---|
| `src/engine/types.ts` | All domain types: Trade, Settings, DayFlag, BlockPlan, DayPlan, Stats, etc. |
| `src/engine/engine.ts` | Pure calculation functions — trading calendar, block plans, daily journal math, stats, equity curve, monthly summary |
| `src/engine/engine.test.ts` | 42 Vitest unit tests with known-good regression values from the original Excel spreadsheet |
| `src/store/store.ts` | Zustand store — currently uses localStorage `persist` middleware. **This will be replaced with API calls in Phase 7.** |
| `src/pages/Dashboard.tsx` | Summary cards + equity curve chart + recent trades |
| `src/pages/Trades.tsx` | Trade entry form + editable trade table |
| `src/pages/Journal.tsx` | Per-day planned / trade-plan / actual grid + rules-followed toggle |
| `src/pages/CapitalPlan.tsx` | Block-by-block planned vs actual capital table |
| `src/pages/Stats.tsx` | Returns, consistency, drawdown, discipline stats |
| `src/pages/Monthly.tsx` | Per-month summary table |
| `src/pages/Settings.tsx` | Edit all assumptions, JSON export/import, reset |
| `src/utils/format.ts` | `fmt.inr()`, `fmt.pct()`, `fmt.pts()` — INR formatting with `Intl.NumberFormat('en-IN')` |
| `src/components/layout/` | Layout shell + Sidebar navigation |

### Current frontend tech stack

- React 19 + Vite + TypeScript
- Tailwind CSS v4
- Recharts (charts)
- Zustand (state)
- React Router v7
- date-fns
- Vitest + jsdom (tests)

### Current data model (in `src/engine/types.ts`)

```ts
interface Trade {
  id: string
  buyDate: string       // ISO yyyy-MM-dd
  sellDate: string      // ISO yyyy-MM-dd
  option: 'CE' | 'PE'
  script: string        // e.g. NIFTY, BANKNIFTY
  qty: number
  buy: number
  sell: number
  setup?: 'Breakout' | 'Reversal' | 'Trend' | 'Range' | 'News' | 'Scalp' | 'Other'
  notes?: string
}

interface Settings {
  startDate: string
  endDate: string
  initialCapital: number
  dailyTargetPct: number
  lotSizes: Record<string, number>   // { NIFTY: 75, BANKNIFTY: 30, FINNIFTY: 65 }
  defaultLotSize: number
  baseLots: number
  pointsPerTrade: number
  ratePerUnit: number
  sessionsPerBlock: number
  capitalBumpPct: number
  planningScript: string
}

interface DayFlag {
  date: string
  rulesFollowed: boolean | null
}
```

The Trade model is intentionally lean — the extended fields (charges, emotions,
entry/exit time, etc.) are added in Phase 8 after the backend exists.

---

## 2. Target architecture

```
trade-journal/              ← React frontend (existing, Vite)
api/                        ← NestJS backend (to be built, lives in same repo root)
  src/
    modules/
      trades/
      journal/
      settings/
      analytics/
      auth/                 ← stubbed now, implemented in Phase 9
    database/
      database.module.ts
      migrations/
        001_create_users.sql
        002_create_settings.sql
        003_create_trades.sql
        004_create_journal_entries.sql
        005_create_strategies.sql
        006_create_tags.sql
    common/
  .env
```

### Why NestJS for the backend

- Modular architecture — each domain (trades, journal, analytics) is isolated
- TypeScript-first with decorators and DI container
- Class-validator for request validation — no manual input checking
- Passport.js integration for auth (JWT + Google OAuth) when needed
- Same patterns scale to microservices later
- Explicitly recommended by the product design doc

### Why PostgreSQL

- ACID-compliant — financial data must never be lost or corrupted
- All fields, types, and constraints are enforced at the DB level
- Later migration path: just change `DATABASE_URL` to point to Supabase
- Works locally via Homebrew (no Docker needed)

### Rule: the engine stays pure

`src/engine/engine.ts` is never touched by the backend work. It stays as
pure TypeScript functions that operate on in-memory data. The API fetches
data from Postgres; the frontend feeds it to the engine; the engine returns
computed values. This is the correct separation.

---

## 3. Full database schema

Run these migrations in order. Each file lives in `api/src/database/migrations/`.

### 001_create_users.sql

```sql
CREATE TABLE users (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email       TEXT UNIQUE NOT NULL,
  name        TEXT,
  avatar_url  TEXT,
  timezone    TEXT DEFAULT 'Asia/Kolkata',
  created_at  TIMESTAMPTZ DEFAULT now(),
  updated_at  TIMESTAMPTZ DEFAULT now()
);
```

### 002_create_settings.sql

```sql
CREATE TABLE settings (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id            UUID REFERENCES users(id) ON DELETE CASCADE,
  start_date         DATE NOT NULL DEFAULT '2026-05-21',
  end_date           DATE NOT NULL DEFAULT '2026-06-30',
  initial_capital    NUMERIC(15,2) NOT NULL DEFAULT 300000,
  daily_target_pct   NUMERIC(5,4)  NOT NULL DEFAULT 0.05,
  lot_sizes          JSONB NOT NULL DEFAULT '{"NIFTY":75,"BANKNIFTY":30,"FINNIFTY":65}',
  default_lot_size   INTEGER NOT NULL DEFAULT 30,
  base_lots          INTEGER NOT NULL DEFAULT 10,
  points_per_trade   NUMERIC(10,2) NOT NULL DEFAULT 100,
  rate_per_unit      NUMERIC(10,2) NOT NULL DEFAULT 1000,
  sessions_per_block INTEGER NOT NULL DEFAULT 10,
  capital_bump_pct   NUMERIC(5,4)  NOT NULL DEFAULT 0.50,
  planning_script    TEXT NOT NULL DEFAULT 'NIFTY',
  created_at         TIMESTAMPTZ DEFAULT now(),
  updated_at         TIMESTAMPTZ DEFAULT now()
);
```

### 003_create_strategies.sql

```sql
CREATE TABLE strategies (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID REFERENCES users(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  description TEXT,
  is_active   BOOLEAN DEFAULT true,
  created_at  TIMESTAMPTZ DEFAULT now(),
  updated_at  TIMESTAMPTZ DEFAULT now(),
  UNIQUE(user_id, name)
);

-- Seed default strategies (user_id NULL = system defaults)
INSERT INTO strategies (name, description) VALUES
  ('Breakout',  'Price breaks above resistance or below support'),
  ('Reversal',  'Counter-trend at key levels'),
  ('Trend',     'Trading with the prevailing trend'),
  ('Range',     'Buying support, selling resistance in a range'),
  ('News',      'Trade around news/event catalyst'),
  ('Scalp',     'Quick in-and-out for small points'),
  ('Other',     'Does not fit other categories');
```

### 004_create_trades.sql

```sql
CREATE TABLE trades (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      UUID REFERENCES users(id) ON DELETE CASCADE,

  -- Core fields (match Excel Trade Log exactly)
  buy_date     DATE NOT NULL,
  sell_date    DATE NOT NULL,
  instrument   TEXT NOT NULL,   -- underlying: NIFTY, BANKNIFTY, APOLLOHOSP
  contract     TEXT,            -- full NSE contract: BANKNIFTY26MAY54000PE (optional)
  option_type  TEXT NOT NULL CHECK (option_type IN ('CE', 'PE', 'Fut')),
  strike       NUMERIC(10,2),   -- strike price (null for futures)
  expiry_date  DATE,            -- contract expiry date
  qty          INTEGER NOT NULL CHECK (qty > 0),
  buy_price    NUMERIC(10,2) NOT NULL,
  sell_price   NUMERIC(10,2) NOT NULL,

  -- Setup / strategy
  setup        TEXT CHECK (setup IN ('Breakout','Reversal','Trend','Range','News','Scalp','Other')),
  strategy_id  UUID REFERENCES strategies(id) ON DELETE SET NULL,

  -- Time tracking (intraday analysis)
  entry_time   TIME,
  exit_time    TIME,

  -- Charges (Indian market: brokerage + STT + exchange fee + GST + stamp duty)
  brokerage    NUMERIC(10,2) NOT NULL DEFAULT 0,
  stt          NUMERIC(10,2) NOT NULL DEFAULT 0,
  exchange_fee NUMERIC(10,2) NOT NULL DEFAULT 0,
  gst          NUMERIC(10,2) NOT NULL DEFAULT 0,
  stamp_duty   NUMERIC(10,2) NOT NULL DEFAULT 0,
  slippage     NUMERIC(10,2) NOT NULL DEFAULT 0,

  -- Risk management
  stop_loss    NUMERIC(10,2),   -- SL price level
  target_price NUMERIC(10,2),   -- target price level
  -- risk_amount and reward_amount are COMPUTED in the engine from the above,
  -- not stored, to keep the DB clean

  -- Psychology / behavioral tracking
  emotion_before   TEXT CHECK (emotion_before IN ('Calm','Confident','Anxious','FOMO','Revenge','Neutral')),
  emotion_after    TEXT CHECK (emotion_after IN ('Happy','Satisfied','Disappointed','Frustrated','Neutral')),
  confidence       SMALLINT CHECK (confidence BETWEEN 1 AND 5),
  mistake_category TEXT CHECK (mistake_category IN ('Early Exit','Late Entry','Oversize','No SL','Revenge Trade','FOMO','None')),
  rules_followed   BOOLEAN,

  -- Evidence / media
  screenshot_url   TEXT,
  tradingview_url  TEXT,
  notes            TEXT,

  created_at  TIMESTAMPTZ DEFAULT now(),
  updated_at  TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX idx_trades_user_sell_date  ON trades(user_id, sell_date);
CREATE INDEX idx_trades_user_buy_date   ON trades(user_id, buy_date);
CREATE INDEX idx_trades_user_instrument ON trades(user_id, instrument);
```

> **Derived values**: `points = sell_price - buy_price` and
> `trade_value = points * qty` and `total_charges = brokerage + stt +
> exchange_fee + gst + stamp_duty + slippage` and
> `net_pnl = trade_value - total_charges` are all computed by the engine,
> never stored. The DB stores only raw inputs.

### 005_create_journal_entries.sql

```sql
-- Replaces the old day_flags table; is a superset of it
CREATE TABLE journal_entries (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id             UUID REFERENCES users(id) ON DELETE CASCADE,
  date                DATE NOT NULL,

  -- Discipline (mirrors Excel "Rules Followed?" column)
  rules_followed      BOOLEAN,
  discipline_score    SMALLINT CHECK (discipline_score BETWEEN 1 AND 10),

  -- Daily reflection (new — not in Excel)
  market_observations TEXT,
  plan_for_day        TEXT,
  mistakes_made       TEXT,
  lessons_learned     TEXT,
  emotional_state     TEXT CHECK (emotional_state IN ('Excellent','Good','Neutral','Poor','Terrible')),

  created_at  TIMESTAMPTZ DEFAULT now(),
  updated_at  TIMESTAMPTZ DEFAULT now(),
  UNIQUE(user_id, date)
);

CREATE INDEX idx_journal_user_date ON journal_entries(user_id, date);
```

### 006_create_tags.sql

```sql
CREATE TABLE tags (
  id       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id  UUID REFERENCES users(id) ON DELETE CASCADE,
  name     TEXT NOT NULL,
  color    TEXT DEFAULT '#6366f1',
  UNIQUE(user_id, name)
);

CREATE TABLE trade_tags (
  trade_id  UUID REFERENCES trades(id) ON DELETE CASCADE,
  tag_id    UUID REFERENCES tags(id) ON DELETE CASCADE,
  PRIMARY KEY (trade_id, tag_id)
);
```

### Row Level Security (define now, enforce when auth lands)

```sql
-- Run after all tables are created
ALTER TABLE users           ENABLE ROW LEVEL SECURITY;
ALTER TABLE settings        ENABLE ROW LEVEL SECURITY;
ALTER TABLE strategies      ENABLE ROW LEVEL SECURITY;
ALTER TABLE trades          ENABLE ROW LEVEL SECURITY;
ALTER TABLE journal_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE tags            ENABLE ROW LEVEL SECURITY;
ALTER TABLE trade_tags      ENABLE ROW LEVEL SECURITY;

-- Permissive until auth is added (replace with user-scoped policies in Phase 9)
CREATE POLICY allow_all ON users           FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY allow_all ON settings        FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY allow_all ON strategies      FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY allow_all ON trades          FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY allow_all ON journal_entries FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY allow_all ON tags            FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY allow_all ON trade_tags      FOR ALL USING (true) WITH CHECK (true);
```

---

## 4. REST API design

Base URL: `http://localhost:3000/api/v1`

### Trades

```
GET    /trades              list all trades (supports ?from=&to=&instrument=)
POST   /trades              create trade
GET    /trades/:id          get one trade
PATCH  /trades/:id          update trade
DELETE /trades/:id          delete trade
```

### Settings

```
GET    /settings            get current settings
PATCH  /settings            update settings (partial)
```

### Journal

```
GET    /journal             list all journal entries
GET    /journal/:date       get entry for a specific date (yyyy-MM-dd)
PUT    /journal/:date       upsert entry for a date
```

### Analytics (computed — no DB writes)

```
GET    /analytics/dashboard    summary cards: target, actual, achieved%, hitRatio, drawdown
GET    /analytics/equity-curve equity curve points (planned + actual per day)
GET    /analytics/stats        full Stats object (streaks, drawdown, discipline)
GET    /analytics/monthly      monthly summary table
GET    /analytics/capital-plan block plan table (planned + actual)
```

### Strategies

```
GET    /strategies          list strategies
POST   /strategies          create custom strategy
PATCH  /strategies/:id      update
DELETE /strategies/:id      delete (only if no trades reference it)
```

### Auth (Phase 9 — stub the routes now)

```
POST   /auth/register
POST   /auth/login
POST   /auth/refresh
POST   /auth/logout
GET    /auth/me
```

---

## 5. NestJS module structure (detailed)

```
api/src/
  main.ts                    bootstrap, global pipes, CORS
  app.module.ts              root module, imports all feature modules

  database/
    database.module.ts       pg Pool provider
    migration-runner.ts      runs SQL files in migrations/ on startup
    migrations/              001_… through 006_… SQL files

  modules/
    trades/
      trades.module.ts
      trades.controller.ts   HTTP handlers — thin, just parse/validate/call service
      trades.service.ts      business logic — queries, maps DB rows to domain types
      dto/
        create-trade.dto.ts  class-validator decorated DTO
        update-trade.dto.ts
        trade-filters.dto.ts

    journal/
      journal.module.ts
      journal.controller.ts
      journal.service.ts
      dto/
        upsert-journal.dto.ts

    settings/
      settings.module.ts
      settings.controller.ts
      settings.service.ts
      dto/
        update-settings.dto.ts

    analytics/
      analytics.module.ts
      analytics.controller.ts
      analytics.service.ts   calls trades.service + journal.service, feeds engine functions

    strategies/
      strategies.module.ts
      strategies.controller.ts
      strategies.service.ts

    auth/                    Phase 9 — create empty module now, implement later
      auth.module.ts

  common/
    types/
      db-row.types.ts        TypeScript types that mirror DB column names (snake_case)
      domain.types.ts        re-exports from frontend engine/types.ts (copy or symlink)
    pipes/
      validation.pipe.ts
    interceptors/
      transform.interceptor.ts  maps snake_case DB rows → camelCase domain types
    guards/
      jwt.guard.ts           Phase 9 — stub now
```

---

## 6. Frontend changes needed (Phase 7 onwards)

### Replace Zustand persist with API calls

Current `src/store/store.ts` uses `persist` middleware which writes to localStorage.
This must be replaced so the store becomes an in-memory cache backed by the API.

New pattern for every action:
```ts
// Before (localStorage only)
addTrade: (trade) => set(s => ({ trades: [...s.trades, trade] }))

// After (optimistic update + API write)
addTrade: async (trade) => {
  set(s => ({ trades: [...s.trades, trade] }))          // optimistic
  await api.post('/trades', trade)                       // persist
}
```

On app mount (`App.tsx` or a top-level `useEffect`):
```ts
const [settings, trades, journal] = await Promise.all([
  api.get('/settings'),
  api.get('/trades'),
  api.get('/journal'),
])
useStore.getState().hydrate({ settings, trades, dayFlags: journal })
```

### New fields in the Trades form (Phase 8)

Add these to `src/pages/Trades.tsx` after the backend exists:
- `instrument` (was `script`) + `contract` (full NSE name, optional)
- `optionType` now includes `Fut` option
- `entryTime` and `exitTime` (time inputs)
- `brokerage`, `stt`, `exchangeFee`, `gst`, `stampDuty` (charges section)
- `stopLoss`, `targetPrice` (risk section)
- `emotionBefore`, `emotionAfter`, `confidence` (psychology section)
- `mistakeCategory`
- `screenshotUrl`, `tradingviewUrl`

### Updated Trade type (after Phase 8)

```ts
interface Trade {
  id: string
  buyDate: string
  sellDate: string
  instrument: string         // NIFTY, BANKNIFTY, APOLLOHOSP
  contract?: string          // BANKNIFTY26MAY54000PE
  optionType: 'CE' | 'PE' | 'Fut'
  strike?: number
  expiryDate?: string
  qty: number
  buyPrice: number
  sellPrice: number
  setup?: string
  strategyId?: string
  entryTime?: string         // HH:mm
  exitTime?: string
  brokerage: number
  stt: number
  exchangeFee: number
  gst: number
  stampDuty: number
  slippage: number
  stopLoss?: number
  targetPrice?: number
  emotionBefore?: string
  emotionAfter?: string
  confidence?: number
  mistakeCategory?: string
  rulesFollowed?: boolean
  screenshotUrl?: string
  tradingviewUrl?: string
  notes?: string
}
```

### Updated engine functions

The engine currently computes:
- `tradePoints(t) = t.sell - t.buy`
- `tradeValue(t) = tradePoints(t) * t.qty`

After Phase 8 extend with:
- `totalCharges(t) = t.brokerage + t.stt + t.exchangeFee + t.gst + t.stampDuty + t.slippage`
- `netPnl(t) = tradeValue(t) - totalCharges(t)`
- `rMultiple(t) = t.stopLoss ? tradePoints(t) / (t.buyPrice - t.stopLoss) : null`

Dashboard and Stats should show **net P&L** (after charges) as the primary number.
Gross P&L (before charges) shown as secondary.

---

## 7. One-time data migration (localStorage → PostgreSQL)

When the backend is first deployed, existing trades and settings in the user's
browser localStorage must be migrated to the DB. The flow:

1. On app startup, check `localStorage.getItem('trade-journal')` for existing data
2. If found, show a one-time migration banner: "Migrate existing data to the database?"
3. On confirm: `POST /api/v1/migrate` with the full localStorage JSON
4. Backend parses it, inserts records, returns success
5. Frontend clears localStorage and refetches from API
6. Banner disappears permanently (store a `migrated: true` flag)

---

## 8. Environment setup on the new machine

### Step 1 — Install prerequisites

```bash
# PostgreSQL
brew install postgresql@17
brew services start postgresql@17
echo 'export PATH="/opt/homebrew/opt/postgresql@17/bin:$PATH"' >> ~/.zshrc
source ~/.zshrc

# Create the database
createdb trade_journal

# NestJS CLI
npm install -g @nestjs/cli

# Verify
psql trade_journal -c "SELECT version();"
nest --version
```

### Step 2 — Clone and run the frontend

```bash
git clone <repo-url>
cd trade-journal
npm install
npm run dev       # should open at http://localhost:5173
npm test          # 42 tests should pass
```

### Step 3 — Scaffold the backend

```bash
nest new api --package-manager npm --skip-git
cd api
npm install pg @nestjs/config class-validator class-transformer
npm install -D @types/pg
```

Create `api/.env`:
```
DATABASE_URL=postgres://localhost:5432/trade_journal
PORT=3000
```

### Step 4 — Run migrations

```bash
# From the api/ directory
psql trade_journal < src/database/migrations/001_create_users.sql
psql trade_journal < src/database/migrations/002_create_settings.sql
psql trade_journal < src/database/migrations/003_create_strategies.sql
psql trade_journal < src/database/migrations/004_create_trades.sql
psql trade_journal < src/database/migrations/005_create_journal_entries.sql
psql trade_journal < src/database/migrations/006_create_tags.sql
```

Or wire up `migration-runner.ts` to run them automatically on `nest start`.

---

## 9. Later: moving local Postgres to Supabase

When ready to go to Supabase (cloud Postgres):

1. Create a free Supabase project at supabase.com
2. In Supabase SQL editor, run the same migration files (001–006)
3. Update `api/.env`:
   ```
   DATABASE_URL=postgresql://postgres:<password>@db.<project>.supabase.co:5432/postgres
   ```
4. Optionally: replace the raw `pg` driver with the Supabase JS client for
   realtime and auth features. The SQL schema stays identical.

Zero code changes are needed — only the connection string changes.

---

## 10. Future phases (do not implement yet)

| Phase | Feature | Notes |
|---|---|---|
| 9 | Auth (JWT + Google OAuth) | Passport.js in NestJS; enable RLS policies in Postgres |
| 10 | Dark mode | Tailwind dark: classes; store preference in settings |
| 11 | Calendar heatmap | Per-day P&L colour grid; Recharts or custom SVG |
| 12 | PDF / Excel reports | `pdfmake` or `exceljs` in the backend |
| 13 | AI coaching layer | Claude API — analyse trade patterns, detect emotional trading |
| 14 | Broker sync | Zerodha Kite Connect API, Upstox API |
| 15 | Mobile app | React Native, same Supabase backend |
| 16 | Screenshot uploads | S3 or Supabase Storage; `screenshot_url` column already in trades table |

---

## 11. Key decisions and why (do not revisit without reason)

| Decision | Rationale |
|---|---|
| NestJS over Express | Modular, DI, class-validator, scales to microservices, matches design doc |
| Raw `pg` driver over Prisma/Drizzle | Simpler, no ORM abstraction layer, SQL is the source of truth, easy to read migrations |
| `user_id` nullable now | Auth is Phase 9; adding the column now costs nothing; retrofitting later is expensive |
| Derived fields in engine, not DB | Engine is tested and trusted; storing derived values introduces dual-source-of-truth risk |
| `option_type` includes `Fut` | Excel data shows futures trades; current app only had CE/PE — this is a real gap |
| Separate `instrument` + `contract` columns | `instrument` = BANKNIFTY for analytics grouping; `contract` = BANKNIFTY26MAY54000PE for display |
| RLS defined now, permissive | When auth is added in Phase 9, just swap policies — no schema change needed |
| localStorage migration helper | Users have existing data; a one-shot migration is necessary |
