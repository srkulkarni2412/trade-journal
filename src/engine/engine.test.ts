import { describe, it, expect } from 'vitest'
import {
  getTradingDays,
  getBlockNumber,
  getLotSize,
  tradePoints,
  tradeValue,
  buildBlockPlans,
  buildDayPlans,
  computeTarget,
  computeActual,
  computeStats,
  buildMonthlySummary,
  buildEquityCurve,
} from './engine'
import type { Settings, Trade, DayFlag } from './types'

// ─── Default settings from roadmap ────────────────────────────────────────────
// start 21-May-2026, end 30-Jun-2026 → 29 trading days, 3 blocks

const DEFAULT_SETTINGS: Settings = {
  startDate: '2026-05-21',
  endDate: '2026-06-30',
  initialCapital: 300_000,
  dailyTargetPct: 0.05,
  lotSizes: { NIFTY: 75, BANKNIFTY: 30, FINNIFTY: 65 },
  defaultLotSize: 30,
  baseLots: 10,
  pointsPerTrade: 100,
  ratePerUnit: 1_000,
  sessionsPerBlock: 10,
  capitalBumpPct: 0.50,
  planningScript: 'NIFTY',
}

// ─── Sample trades from roadmap ────────────────────────────────────────────────
const SAMPLE_TRADES: Trade[] = [
  { id: '1', buyDate: '2026-05-21', sellDate: '2026-05-21', option: 'CE', script: 'NIFTY',    qty: 50, buy: 100, sell: 130 },
  { id: '2', buyDate: '2026-05-21', sellDate: '2026-05-21', option: 'PE', script: 'NIFTY',    qty: 50, buy: 200, sell: 170 },
  { id: '3', buyDate: '2026-05-22', sellDate: '2026-05-22', option: 'CE', script: 'NIFTY',    qty: 50, buy: 100, sell: 90  },
  { id: '4', buyDate: '2026-05-25', sellDate: '2026-05-25', option: 'CE', script: 'BANKNIFTY', qty: 30, buy: 300, sell: 360 },
  { id: '5', buyDate: '2026-05-26', sellDate: '2026-05-26', option: 'PE', script: 'NIFTY',    qty: 50, buy: 150, sell: 210 },
  { id: '6', buyDate: '2026-06-01', sellDate: '2026-06-01', option: 'CE', script: 'NIFTY',    qty: 50, buy: 100, sell: 80  },
]

// ─── Lot size helpers ─────────────────────────────────────────────────────────

describe('getLotSize', () => {
  it('returns instrument-specific lot size when present', () => {
    expect(getLotSize(DEFAULT_SETTINGS, 'NIFTY')).toBe(75)
    expect(getLotSize(DEFAULT_SETTINGS, 'BANKNIFTY')).toBe(30)
  })
  it('falls back to defaultLotSize for unknown instruments', () => {
    expect(getLotSize(DEFAULT_SETTINGS, 'MIDCPNIFTY')).toBe(30)
  })
})

// ─── Trading calendar ──────────────────────────────────────────────────────────

describe('getTradingDays', () => {
  it('returns only weekdays', () => {
    const days = getTradingDays(DEFAULT_SETTINGS)
    for (const d of days) {
      const day = new Date(d).getDay()
      expect(day).not.toBe(0) // Sunday
      expect(day).not.toBe(6) // Saturday
    }
  })

  it('produces 29 trading days for the default range', () => {
    const days = getTradingDays(DEFAULT_SETTINGS)
    expect(days).toHaveLength(29)
  })

  it('starts on 2026-05-21 and ends on 2026-06-30', () => {
    const days = getTradingDays(DEFAULT_SETTINGS)
    expect(days[0]).toBe('2026-05-21')
    expect(days[days.length - 1]).toBe('2026-06-30')
  })
})

// ─── Block numbering ───────────────────────────────────────────────────────────

describe('getBlockNumber', () => {
  it('day index 0 → block 1', () => expect(getBlockNumber(0, 10)).toBe(1))
  it('day index 9 → block 1', () => expect(getBlockNumber(9, 10)).toBe(1))
  it('day index 10 → block 2', () => expect(getBlockNumber(10, 10)).toBe(2))
  it('day index 19 → block 2', () => expect(getBlockNumber(19, 10)).toBe(2))
  it('day index 20 → block 3', () => expect(getBlockNumber(20, 10)).toBe(3))
})

// ─── Per-trade primitives ──────────────────────────────────────────────────────

describe('tradePoints / tradeValue', () => {
  it('CE win: points = 30, value = 1500', () => {
    expect(tradePoints(SAMPLE_TRADES[0])).toBe(30)
    expect(tradeValue(SAMPLE_TRADES[0])).toBe(1500)
  })

  it('PE loss: points = -30, value = -1500', () => {
    expect(tradePoints(SAMPLE_TRADES[1])).toBe(-30)
    expect(tradeValue(SAMPLE_TRADES[1])).toBe(-1500)
  })

  it('BANKNIFTY win: points = 60, value = 1800', () => {
    expect(tradePoints(SAMPLE_TRADES[3])).toBe(60)
    expect(tradeValue(SAMPLE_TRADES[3])).toBe(1800)
  })
})

// ─── Capital Plan — known-good numbers ────────────────────────────────────────

describe('buildBlockPlans', () => {
  it('produces 3 blocks for the default range', () => {
    const plans = buildBlockPlans(DEFAULT_SETTINGS, [])
    expect(plans).toHaveLength(3)
  })

  it('block planned bases: 300,000 → 375,000 → 468,750', () => {
    const plans = buildBlockPlans(DEFAULT_SETTINGS, [])
    expect(plans[0].plannedBase).toBe(300_000)
    expect(plans[1].plannedBase).toBe(375_000)
    expect(plans[2].plannedBase).toBeCloseTo(468_750, 2)
  })

  it('lots per block: 10 → 13 → 16', () => {
    const plans = buildBlockPlans(DEFAULT_SETTINGS, [])
    expect(plans[0].lots).toBe(10)
    expect(plans[1].lots).toBe(13)
    expect(plans[2].lots).toBe(16)
  })

  it('TARGET = 548,437.50', () => {
    const plans = buildBlockPlans(DEFAULT_SETTINGS, [])
    expect(computeTarget(plans)).toBeCloseTo(548_437.5, 1)
  })

  // Actual track with sample trades
  it('block 1 actual profit = 3,300', () => {
    // Block 1 = days 1-10 (May 21 – Jun 3). Jun 1 is day 8 → block 1.
    // 21-May: 0; 22-May: -500; 25-May: +1800; 26-May: +3000; 1-Jun: -1000 → 3300.
    // Note: roadmap listed 4,300, which omits the Jun 1 loss — that is a roadmap inconsistency.
    const plans = buildBlockPlans(DEFAULT_SETTINGS, SAMPLE_TRADES)
    expect(plans[0].actualProfit).toBe(3_300)
  })

  it('block 1 actual bump = 1,650', () => {
    const plans = buildBlockPlans(DEFAULT_SETTINGS, SAMPLE_TRADES)
    expect(plans[0].actualBump).toBe(1_650)
  })

  it('block 2 actual base = 301,650', () => {
    const plans = buildBlockPlans(DEFAULT_SETTINGS, SAMPLE_TRADES)
    expect(plans[1].actualBase).toBe(301_650)
  })
})

// ─── ACTUAL total return ───────────────────────────────────────────────────────

describe('computeActual', () => {
  it('total return = 3,300 with sample trades', () => {
    // 1500 - 1500 - 500 + 1800 + 3000 - 1000 = 3300
    expect(computeActual(SAMPLE_TRADES)).toBe(3_300)
  })
})

// ─── Daily actual returns ─────────────────────────────────────────────────────

describe('buildDayPlans — daily actual returns', () => {
  const dayPlans = buildDayPlans(DEFAULT_SETTINGS, SAMPLE_TRADES, [])

  const byDate = Object.fromEntries(dayPlans.map(d => [d.date, d]))

  it('21-May actualReturn = 0 (breakeven: +1500 and −1500)', () => {
    expect(byDate['2026-05-21'].actualReturn).toBe(0)
  })

  it('22-May actualReturn = −500', () => {
    expect(byDate['2026-05-22'].actualReturn).toBe(-500)
  })

  it('25-May actualReturn = 1800', () => {
    expect(byDate['2026-05-25'].actualReturn).toBe(1_800)
  })

  it('26-May actualReturn = 3000', () => {
    expect(byDate['2026-05-26'].actualReturn).toBe(3_000)
  })

  it('1-Jun actualReturn = −1000', () => {
    expect(byDate['2026-06-01'].actualReturn).toBe(-1_000)
  })
})

// ─── Stats — streaks & drawdown ───────────────────────────────────────────────

describe('computeStats', () => {
  const blockPlans = buildBlockPlans(DEFAULT_SETTINGS, SAMPLE_TRADES)
  const dayPlans = buildDayPlans(DEFAULT_SETTINGS, SAMPLE_TRADES, [])
  const stats = computeStats(dayPlans, blockPlans, [])

  it('largest winning day = 3,000', () => {
    expect(stats.largestWinningDay).toBe(3_000)
  })

  it('largest losing day = −1,000', () => {
    expect(stats.largestLosingDay).toBe(-1_000)
  })

  it('longest winning streak = 2', () => {
    expect(stats.longestWinStreak).toBe(2)
  })

  it('longest losing streak = 1', () => {
    expect(stats.longestLossStreak).toBe(1)
  })

  it('current streak = −1 (most recent is a loss)', () => {
    expect(stats.currentStreak).toBe(-1)
  })

  it('max drawdown ≈ 0.33%', () => {
    // peak after 26-May: 300000 + 0 - 500 + 1800 + 3000 = 304300
    // After 1-Jun loss of 1000: closing = 303300; dd = 1000/304300 ≈ 0.0033
    expect(stats.maxDrawdown).toBeCloseTo(0.0033, 3)
  })

  it('hit ratio = 2 wins / (2 wins + 2 losses) for first 4 non-zero days', () => {
    // win days: 25-May (1800), 26-May (3000)
    // loss days: 22-May (-500), 1-Jun (-1000)
    // breakeven: 21-May (0) — not counted
    expect(stats.winningDays).toBe(2)
    expect(stats.losingDays).toBe(2)
    expect(stats.hitRatio).toBeCloseTo(0.5, 5)
  })
})

// ─── Equity curve ─────────────────────────────────────────────────────────────

describe('buildEquityCurve', () => {
  it('returns one point per trading day', () => {
    const dayPlans = buildDayPlans(DEFAULT_SETTINGS, SAMPLE_TRADES, [])
    const curve = buildEquityCurve(dayPlans)
    expect(curve).toHaveLength(dayPlans.length)
  })

  it('each point has date, planned, actual', () => {
    const dayPlans = buildDayPlans(DEFAULT_SETTINGS, [], [])
    const curve = buildEquityCurve(dayPlans)
    expect(curve[0]).toMatchObject({ date: expect.any(String), planned: expect.any(Number), actual: expect.any(Number) })
  })
})

// ─── Monthly summary ───────────────────────────────────────────────────────────

describe('buildMonthlySummary', () => {
  it('produces May and June summary rows', () => {
    const dayPlans = buildDayPlans(DEFAULT_SETTINGS, SAMPLE_TRADES, [])
    const months = buildMonthlySummary(dayPlans, [])
    const keys = months.map(m => m.month)
    expect(keys).toContain('2026-05')
    expect(keys).toContain('2026-06')
  })

  it('discipline % = 0 when no flags', () => {
    const dayPlans = buildDayPlans(DEFAULT_SETTINGS, [], [])
    const months = buildMonthlySummary(dayPlans, [])
    for (const m of months) expect(m.rulesFollowedPct).toBe(0)
  })

  it('discipline % = 1 when all flags are true', () => {
    const days = getTradingDays(DEFAULT_SETTINGS)
    const flags: DayFlag[] = days.map(d => ({ date: d, rulesFollowed: true }))
    const dayPlans = buildDayPlans(DEFAULT_SETTINGS, [], flags)
    const months = buildMonthlySummary(dayPlans, flags)
    for (const m of months) expect(m.rulesFollowedPct).toBe(1)
  })
})

// ─── Zero-division guards ──────────────────────────────────────────────────────

describe('zero-division guards', () => {
  it('computeStats does not throw with empty dayPlans', () => {
    expect(() => computeStats([], [], [])).not.toThrow()
  })

  it('buildMonthlySummary does not throw with empty input', () => {
    expect(() => buildMonthlySummary([], [])).not.toThrow()
  })

  it('computeTarget returns 0 for empty blockPlans', () => {
    expect(computeTarget([])).toBe(0)
  })

  it('computeActual returns 0 for empty trades', () => {
    expect(computeActual([])).toBe(0)
  })
})
