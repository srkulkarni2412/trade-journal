# Trade Journal — Project Context

> **Read this at the start of every session.** It replaces memory entries and covers both the React app and the Excel reference journal.

---

## What this project is

A self-hosted F&O trade journal replacing an Excel file. The goal is a single web app where you:
1. Drop a Zerodha tradebook → FIFO-matches executions automatically
2. See the full trade log with gross P&L
3. Enter daily net P&L (post brokerage/taxes) manually
4. Get insights: equity curve (gross vs net), stats, streaks, drawdown

Stack: **React 19 + Vite 8 + TypeScript + Tailwind CSS v4 + Zustand + Recharts + Vitest**

---

## Repository layout

```
~/Documents/Repository/trade-journal/
  src/
    engine/
      types.ts         — all domain types
      engine.ts        — pure calc: block plans, day plans, stats, equity curve
      fifo.ts          — FIFO match engine (ported from Python zerodha_to_journal.py)
      tradebook.ts     — Zerodha .xlsx parser → Execution[]
      engine.test.ts   — 42 unit tests (run: npm test)
    store/
      store.ts         — Zustand store, persisted to localStorage key 'trade-journal'
    pages/
      Dashboard.tsx    — KPI cards + equity curve with Gross/Net tab toggle
      Trades.tsx       — trade list + manual add/edit/delete
      Import.tsx       — drag-drop Zerodha tradebook → FIFO preview → bulk import
      Journal.tsx      — daily grid (planned vs actual, rules-followed flag)
                         ⚠ MISSING: Net P&L input column — see Gap 1 below
      Stats.tsx        — stats page (currently gross-only — see Gap 3)
      CapitalPlan.tsx, Monthly.tsx, Settings.tsx
    components/layout/
      Sidebar.tsx      — nav links: Dashboard | Trades | ↑ Import | Journal | ...
  CONTEXT.md           — this file
```

---

## Key types

```typescript
// types.ts
Trade:    { id, buyDate, sellDate, option: 'CE'|'PE'|'FUT', script, qty, buy, sell, setup?, notes? }
DayFlag:  { date, rulesFollowed: boolean|null, netPL?: number }
Settings: {
  startDate: '2026-05-21', endDate: '2026-06-30',
  initialCapital: 300000, dailyTargetPct: 0.05,
  lotSizes: { NIFTY:75, BANKNIFTY:30, FINNIFTY:65 }, defaultLotSize: 30,
  baseLots: 10, sessionsPerBlock: 10, capitalBumpPct: 0.50,
  planningScript: 'NIFTY'
}
```

---

## Store actions

| Action | Purpose |
|--------|---------|
| `addTrade / updateTrade / deleteTrade` | Manual trade management |
| `setDayFlag(date, rulesFollowed)` | Discipline tracking per day |
| `setNetPL(date, netPL)` | Store post-brokerage net P&L per day into DayFlag.netPL |
| `bulkImportTrades(trades, 'replace'\|'append')` | Import from tradebook FIFO output |
| `updateSettings / importState / resetToDefaults` | Settings management |

---

## Engine logic summary

**`buildDayPlans(settings, trades, dayFlags)`**
- Produces one row per trading day (weekdays only, startDate–endDate)
- `actualReturn` = sum of `(sell-buy)*qty` for trades with that `sellDate` (gross)
- `actualOpening` rolls from `initialCapital` adding gross `actualReturn` each day
- ⚠ Does NOT use `netPL` — the rolling balance is gross

**`computeStats(dayPlans, blockPlans, dayFlags)`**
- Hit ratio, streaks, current/max drawdown, discipline %
- ⚠ All gross — no net stats variant yet

**`buildEquityCurve(dayPlans)`**
- Returns `{ date, planned, actual }` — both gross

**`fifoMatch(executions)`** (fifo.ts)
- LONG queue + SHORT queue per symbol
- BUY: closes shorts first (buy-to-cover), then adds to longs
- SELL: closes longs first (FIFO), then adds to shorts
- SHORT detection: `buyDate > sellDate` → `closeDate = buyDate`

**`aggregatePairs(pairs, startDate?)`** (fifo.ts)
- Groups by (symbol, buyDate, sellDate), weighted-avg prices
- Filters: only pairs where `closeDate >= startDate`

**`parseTradebook(file)`** (tradebook.ts)
- Reads Zerodha F&O sheet, finds header row by "Symbol" + "Trade Type"
- Returns `Execution[] = { symbol, date, type:'buy'|'sell', qty, price, oet, tid }`

---

## Dashboard: Gross / Net tabs

**Gross tab** — reads from engine output (trades):
- KPIs: Target, Gross P&L, Return %, Hit Ratio, Drawdown
- Equity curve: Planned (indigo) + Gross actual (green)

**Net tab** — reads from `dayFlags[].netPL`:
- KPIs: Net P&L, Net Return %, Charges Paid (gross − net), Hit Ratio, Drawdown
- Equity curve: Planned (faded) + Gross (dashed grey) + Net (solid green)
- Net equity is computed separately: `initialCapital + Σ netPL` — NOT from the engine
- If no netPL data entered yet, net line is absent with a hint message

---

## Excel reference journal (~/Documents/Personal/Stocks/)

> This is the source of truth for what the React app should replicate.

**Files:**
- `Trade_Journal_filled.xlsx` — 94 trade rows, May 21–Jun 12 2026
- `trade_journal_dashboard.html` — standalone HTML dashboard (gross/net tabs, complete)
- `zerodha_to_journal.py` — Python FIFO population script (openpyxl)

**Excel Trade Journal sheet — key column chain:**
```
Col N  Opening       = prev day's Closing (or initialCapital on day 1)
Col O  Actual Return = SUMIFS('Trade Log'!I:I, 'Trade Log'!B:B, date)  [gross, auto]
Col R  Net P&L       = MANUAL ENTRY by user (post brokerage + taxes)
Col P  Closing       = N + R
Col Q  % Return      = R / N
Col X  Streak        = based on Q
Col Y  Peak          = based on P and Q
Col Z  Drawdown      = based on P and Y
```
- Weekend rows (rows 5,12,19,26) have weekly subtotals in col R
- Row 1 net total: `=SUMPRODUCT((WEEKDAY(A3:A43,2)<6)*IF(ISNUMBER(R3:R43),R3:R43,0))`

**Current data snapshot (Jun 12 2026):**
- Gross P&L: ₹20,230.23
- Net P&L total: −₹64,736 (17 trading days entered)

**Zerodha tradebook:**
- `~/Downloads/tradebook-YUV482-FO (1).xlsx`
- Sheet: "F&O", headers at row 15, Client: YUV482

---

## Gaps vs Excel — must fix

### Gap 1 — Journal page missing Net P&L input (HIGHEST PRIORITY)
`DayFlag.netPL` and `setNetPL()` exist in the store, but the Journal page UI has no column to enter it.

**What to build:**
Add a "Net P&L" editable number input per row in the Journal daily grid.
Show three columns in the Actual section:
- Gross Return (auto, from trades) — read-only
- Net P&L (manual input) → calls `setNetPL(date, value)` on blur/enter
- Net Closing = Opening + Net P&L (computed display)

This is the daily workflow: every evening, enter the post-brokerage number, everything updates.

### Gap 2 — Rolling opening balance is gross, not net
`buildDayPlans()` rolls `actualOpening` using gross `actualReturn`. In Excel, the next day's Opening = previous day's Closing = Opening + **Net** P&L.

**Decision made:** Keep the current separation — Dashboard net equity curve is the source of truth for account balance (computes from initialCapital + netPL entries). The Journal page's "Actual Opening" shows gross-based rolling balance as a reference. This avoids touching the engine and breaking tests.

If this feels wrong after using it, option is: pass `netPLMap` into `buildDayPlans` and roll on net when available.

### Gap 3 — Stats are gross-only
`computeStats()` uses gross `actualReturn`. Net stats (streak, drawdown, hit ratio by day) need a separate computation from `dayFlags.netPL`.

**What to build:**
In the Stats page, add a Gross/Net toggle. Net stats computed as:
- Win day = `netPL > 0`, Loss day = `netPL < 0`
- Streak and drawdown from the net equity curve

### Gap 4 — Monthly page gross-only
`buildMonthlySummary()` uses gross. Should show net monthly total when netPL data is available.

---

## What to build next (in order)

1. **Journal page Net P&L input** — Gap 1 above. Daily workflow. Inline editable per row.
2. **Stats page net toggle** — Gap 3. Gross/Net tab, same pattern as Dashboard.
3. **Monthly page net column** — Gap 4. Add a "Net" column to the monthly summary table.
4. *(Later)* Consider rolling the opening on net in the engine — Gap 2.

---

## Running the project

```bash
cd ~/Documents/Repository/trade-journal
npm run dev      # start dev server
npm test         # run 42 unit tests
npm run build    # type-check + production build
```

---

## User workflow (from Jun 15 2026 onwards)

1. **Weekly:** Download new Zerodha F&O tradebook → go to ↑ Import → drop file → set start date → preview → confirm import
2. **Daily:** Open Journal page → find today's row → enter Net P&L (post brokerage) in the input
3. **Review:** Dashboard gross/net tabs for equity curve and KPIs

---

## Future: SaaS / Deployment path

> Current state: personal use only, localhost. Excel + standalone HTML dashboard is still the source of truth. This section documents what a proper deployment would look like when needed.

### Current persistence model
- All data lives in browser `localStorage` (Zustand `persist` middleware, key: `trade-journal`)
- Works fine on one device + one browser
- Risk: browser cache clear or OS reinstall wipes all data
- Mitigation for now: Settings → Export JSON → save weekly as backup

### Phase 1 — Personal deployment (single user)
Deploy as a **static SPA on Fly.io** with **SQLite on a persistent volume**.

**What changes:**
- Replace Zustand `persist` (localStorage) with API calls to a small backend
- Backend: Node/Hono (or Bun) — thin REST layer, ~5 endpoints:
  - `GET /state` — return full AppState JSON
  - `PUT /trades`, `PUT /dayFlags`, `PUT /settings` — upsert
  - `DELETE /trades/:id`
- Database: SQLite file at `/data/journal.db` on a Fly.io volume (persists across deploys)
- Auth: single hardcoded token in env var (personal use, no multi-user needed)

**Effort:** ~2–3 days  
**Cost:** ~$3–5/month (Fly.io micro VM + persistent volume)  
**Backup:** `fly ssh console` → `sqlite3 /data/journal.db .dump > backup.sql`

### Phase 2 — SaaS (multi-user)
If opened to other traders:

- **Auth:** Clerk or Auth.js (Google OAuth, since target users are Indian retail traders with Google accounts)
- **Database:** Postgres on Fly.io (or Supabase for managed option) — one schema per user via `user_id` foreign key on all tables
- **Broker integrations:** Zerodha Kite Connect API for auto-import (instead of manual tradebook download)
- **Pricing model:** free tier (1 active block / 30 days history) → ₹299/month unlimited
- **Key schema tables:** `users`, `trades`, `day_flags`, `settings` — all with `user_id`

**Effort:** ~3–4 weeks for a shippable v1  
**What makes it defensible:** FIFO engine accuracy + net P&L tracking + block-based capital planning (not available in generic journal tools like Tradezella/Journalytix for Indian F&O)

### Migration path from localStorage → backend
When ready, the migration is:
1. Settings → Export JSON (gets full `AppState`)
2. POST that JSON to the new `/import` endpoint
3. Switch the Zustand store actions to call the API instead of local state
4. The React components stay 100% unchanged (they only talk to the store)
