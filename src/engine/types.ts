// ─── Domain types ─────────────────────────────────────────────────────────────

export interface Trade {
  id: string
  buyDate: string   // ISO yyyy-MM-dd
  sellDate: string  // ISO yyyy-MM-dd
  option: 'CE' | 'PE' | 'FUT'
  script: string    // NIFTY, BANKNIFTY, …
  qty: number
  buy: number
  sell: number
  setup?: 'Breakout' | 'Reversal' | 'Trend' | 'Range' | 'News' | 'Scalp' | 'Other'
  notes?: string
}

export interface DayFlag {
  date: string       // ISO yyyy-MM-dd
  rulesFollowed: boolean | null
  netPL?: number     // net P&L after brokerage/taxes (manual entry)
}

export interface Settings {
  startDate: string          // ISO yyyy-MM-dd  e.g. 2026-05-21
  endDate: string            // ISO yyyy-MM-dd  e.g. 2026-06-30
  initialCapital: number     // 300000
  dailyTargetPct: number     // 0.05
  // per-instrument lot sizes; fallback to defaultLotSize when instrument not listed
  lotSizes: Record<string, number>  // e.g. { NIFTY: 75, BANKNIFTY: 30, FINNIFTY: 65 }
  defaultLotSize: number     // used when script not in lotSizes
  baseLots: number           // 10
  pointsPerTrade: number     // 100
  ratePerUnit: number        // 1000
  sessionsPerBlock: number   // 10
  capitalBumpPct: number     // 0.50
  // primary script used for the journal Trade Plan column projections
  planningScript: string     // e.g. 'NIFTY'
}

// ─── Engine output types ───────────────────────────────────────────────────────

export interface BlockPlan {
  block: number
  sessionsInBlock: number
  plannedBase: number
  plannedDailyExp: number
  plannedBlockProfit: number
  plannedBump: number
  lots: number
  // actual
  actualBase: number
  actualProfit: number
  actualBump: number
}

export interface DayPlan {
  date: string
  tradeDayNumber: number
  block: number
  // Section 1 — Planned
  plannedOpening: number
  expectedReturn: number
  plannedClosing: number
  // Section 2 — Trade Plan
  lot: number
  quantity: number
  amountInvested: number
  pctInvested: number
  // Section 3 — Actual
  actualOpening: number
  actualReturn: number
  actualClosing: number
  pctReturn: number
  // discipline
  rulesFollowed: boolean | null
}

export interface Stats {
  totalActual: number
  totalTarget: number
  achievedPct: number
  winningDays: number
  losingDays: number
  hitRatio: number
  avgWinningDay: number
  avgLosingDay: number
  largestWinningDay: number
  largestLosingDay: number
  longestWinStreak: number
  longestLossStreak: number
  currentStreak: number   // positive = winning, negative = losing
  currentDrawdown: number
  maxDrawdown: number
  rulesFollowedPct: number
}

export interface MonthSummary {
  month: string   // 'YYYY-MM'
  label: string   // 'May 2026'
  tradingDays: number
  totalReturn: number
  winningDays: number
  losingDays: number
  hitRatio: number
  bestDay: number
  worstDay: number
  rulesFollowedPct: number
}

export interface EquityPoint {
  date: string
  planned: number
  actual: number
}

export interface AppState {
  settings: Settings
  trades: Trade[]
  dayFlags: DayFlag[]
}
