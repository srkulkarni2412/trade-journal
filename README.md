# Trade Journal

A client-side web app for tracking options trades on NSE instruments (NIFTY, BANKNIFTY, FINNIFTY, etc.). Replaces an Excel trade journal with a proper dashboard, calculation engine, and persistent local storage.

## What it does

- Records options trades (CE/PE, script, buy/sell price, quantity, setup, notes)
- Runs a **capital compounding model** — divides the trading period into blocks; each profitable block bumps the capital base by a configurable percentage
- Produces a **daily journal** showing planned vs actual returns per trading day
- Tracks **stats**: hit ratio, streaks, drawdown, discipline score
- Shows a **monthly summary** and an **equity curve** (planned vs actual)
- All data is stored in the browser's `localStorage` and can be exported/imported as JSON

No backend, no login, no external services. Everything runs in the browser.

---

## Tech stack

| Concern | Library |
|---|---|
| Framework | React 19 + Vite + TypeScript |
| Styling | Tailwind CSS v4 |
| Charts | Recharts |
| State & persistence | Zustand (with `persist` middleware → localStorage) |
| Routing | React Router v7 |
| Date math | date-fns |
| Testing | Vitest + jsdom |
| Currency formatting | `Intl.NumberFormat('en-IN')` |

---

## Project structure

```
src/
  engine/
    types.ts          — domain types (Trade, Settings, DayPlan, BlockPlan, Stats, …)
    engine.ts         — pure calculation functions, no UI
    engine.test.ts    — Vitest unit tests with known-good regression values
  store/
    store.ts          — Zustand store (addTrade, updateTrade, deleteTrade, setDayFlag, updateSettings, importState, resetToDefaults)
  pages/
    Dashboard.tsx     — summary cards + equity-curve chart + recent trades
    Trades.tsx        — trade entry form + editable trade table
    Journal.tsx       — per-day planned / trade-plan / actual grid + rules-followed toggle
    CapitalPlan.tsx   — block-by-block planned vs actual capital table
    Stats.tsx         — returns, consistency, drawdown, discipline stats
    Monthly.tsx       — per-month summary table
    Settings.tsx      — edit assumptions, export/import JSON, reset
  components/layout/
    Layout.tsx        — page shell
    Sidebar.tsx       — navigation
  utils/
    format.ts         — fmt.inr(), fmt.pct(), fmt.pts() helpers
```

---

## Getting started

```bash
npm install
npm run dev          # dev server at http://localhost:5173
npm test             # run Vitest unit tests
npm run build        # production build
```

---

## Calculation engine

The engine (`src/engine/engine.ts`) is a set of **pure functions** with no UI dependencies. The core model:

1. **Trading calendar** — all weekdays between `startDate` and `endDate`
2. **Blocks** — trading days are grouped into blocks of `sessionsPerBlock` days each
3. **Planned track** — each block compounds the capital base by 50% of the previous block's planned profit
4. **Actual track** — same structure, but uses real trade values summed by `sellDate`
5. **Daily journal** — per-day planned opening/closing (linear) and actual opening/closing (cumulative from trades)
6. **Stats** — hit ratio, streaks (breakeven days don't break a streak), drawdown, discipline %

All functions are unit-tested against known-good values from the original spreadsheet (see `engine.test.ts`).

### Default settings (regression baseline)

| Setting | Value |
|---|---|
| Period | 2026-05-21 → 2026-06-30 (29 trading days) |
| Initial capital | ₹3,00,000 |
| Daily target | 5% |
| Sessions per block | 10 |
| Capital bump | 50% |
| Base lots | 10 |
| Instruments | NIFTY (75), BANKNIFTY (30), FINNIFTY (65) |

Expected results with default settings: TARGET = ₹5,48,437.50 across 3 blocks (bases: 3,00,000 → 3,75,000 → 4,68,750).

---

## Data model

```ts
interface Trade {
  id: string
  buyDate: string    // ISO yyyy-MM-dd
  sellDate: string   // ISO yyyy-MM-dd
  option: 'CE' | 'PE'
  script: string     // NIFTY, BANKNIFTY, …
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
  dailyTargetPct: number        // 0.05 = 5%
  lotSizes: Record<string, number>   // per-instrument: { NIFTY: 75, BANKNIFTY: 30, … }
  defaultLotSize: number        // fallback for unknown instruments
  baseLots: number
  pointsPerTrade: number        // used for trade-plan projection only
  ratePerUnit: number
  sessionsPerBlock: number
  capitalBumpPct: number        // 0.50 = 50%
  planningScript: string        // instrument used for journal Trade Plan column
}
```

All app state (`settings`, `trades[]`, `dayFlags[]`) is serialised as one JSON object. Use **Settings → Export JSON** to back up.

---

## Roadmap

See [TODO.md](TODO.md) for the detailed task list.

Broad phases:
- **Phases 0–6** — fully client-side, no backend (current focus)
- **Phase 7** — optional backend/sync (Supabase or similar) if multi-device access is needed later
