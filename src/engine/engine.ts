import { eachDayOfInterval, parseISO, isWeekend, format } from 'date-fns'
import type {
  Settings, Trade, DayFlag,
  BlockPlan, DayPlan, Stats, MonthSummary, EquityPoint,
} from './types'

// ─── Trading calendar ──────────────────────────────────────────────────────────

export function getTradingDays(settings: Settings): string[] {
  const days = eachDayOfInterval({
    start: parseISO(settings.startDate),
    end: parseISO(settings.endDate),
  })
  return days
    .filter(d => !isWeekend(d))
    .map(d => format(d, 'yyyy-MM-dd'))
}

export function getBlockNumber(tradeDayIndex: number, sessionsPerBlock: number): number {
  return Math.ceil((tradeDayIndex + 1) / sessionsPerBlock)
}

// ─── Lot size helpers ─────────────────────────────────────────────────────────

export function getLotSize(settings: Settings, script: string): number {
  return settings.lotSizes[script] ?? settings.defaultLotSize
}

// ─── Per-trade primitives ──────────────────────────────────────────────────────

export function tradePoints(trade: Trade): number {
  return trade.sell - trade.buy
}

export function tradeValue(trade: Trade): number {
  return tradePoints(trade) * trade.qty
}

// ─── Capital Plan — Planned track ─────────────────────────────────────────────

export function buildBlockPlans(settings: Settings, trades: Trade[]): BlockPlan[] {
  const tradingDays = getTradingDays(settings)
  if (tradingDays.length === 0) return []

  const totalBlocks = getBlockNumber(tradingDays.length - 1, settings.sessionsPerBlock)

  // Count sessions per block
  const sessionsInBlock: number[] = Array(totalBlocks).fill(0)
  for (let i = 0; i < tradingDays.length; i++) {
    const b = getBlockNumber(i, settings.sessionsPerBlock) - 1
    sessionsInBlock[b]++
  }

  // Map sellDate → total trade value for that day
  const tradeValueByDate = new Map<string, number>()
  for (const t of trades) {
    const prev = tradeValueByDate.get(t.sellDate) ?? 0
    tradeValueByDate.set(t.sellDate, prev + tradeValue(t))
  }

  // Days per block (for summing actual profits)
  const daysByBlock: string[][] = Array.from({ length: totalBlocks }, () => [])
  for (let i = 0; i < tradingDays.length; i++) {
    const b = getBlockNumber(i, settings.sessionsPerBlock) - 1
    daysByBlock[b].push(tradingDays[i])
  }

  const plans: BlockPlan[] = []

  let plannedBase = settings.initialCapital
  let actualBase = settings.initialCapital

  for (let b = 0; b < totalBlocks; b++) {
    const blockNum = b + 1
    const sessions = sessionsInBlock[b]

    // Planned
    const plannedDailyExp = plannedBase * settings.dailyTargetPct
    const plannedBlockProfit = plannedDailyExp * sessions
    const plannedBump = plannedBlockProfit * settings.capitalBumpPct
    const lots = Math.round(settings.baseLots * plannedBase / settings.initialCapital)

    // Actual
    let actualProfit = 0
    for (const d of daysByBlock[b]) {
      actualProfit += tradeValueByDate.get(d) ?? 0
    }
    const actualBump = actualProfit > 0 ? actualProfit * settings.capitalBumpPct : 0

    plans.push({
      block: blockNum,
      sessionsInBlock: sessions,
      plannedBase,
      plannedDailyExp,
      plannedBlockProfit,
      plannedBump,
      lots,
      actualBase,
      actualProfit,
      actualBump,
    })

    plannedBase = plannedBase + plannedBump
    actualBase = actualBase + actualBump
  }

  return plans
}

// ─── Journal — daily grid ─────────────────────────────────────────────────────

export function buildDayPlans(
  settings: Settings,
  trades: Trade[],
  dayFlags: DayFlag[],
): DayPlan[] {
  const tradingDays = getTradingDays(settings)
  const blockPlans = buildBlockPlans(settings, trades)

  const tradeValueByDate = new Map<string, number>()
  for (const t of trades) {
    const prev = tradeValueByDate.get(t.sellDate) ?? 0
    tradeValueByDate.set(t.sellDate, prev + tradeValue(t))
  }

  const flagByDate = new Map<string, boolean | null>()
  for (const f of dayFlags) {
    flagByDate.set(f.date, f.rulesFollowed)
  }

  const days: DayPlan[] = []
  let plannedOpening = settings.initialCapital
  let actualOpening = settings.initialCapital

  for (let i = 0; i < tradingDays.length; i++) {
    const date = tradingDays[i]
    const blockIndex = getBlockNumber(i, settings.sessionsPerBlock) - 1
    const bp = blockPlans[blockIndex]

    // Section 1 — Planned
    const expectedReturn = bp.plannedBase * settings.dailyTargetPct
    const plannedClosing = plannedOpening + expectedReturn

    // Section 2 — Trade Plan (uses planningScript's lot size for projection)
    const lot = bp.lots
    const quantity = lot * getLotSize(settings, settings.planningScript)
    const amountInvested = quantity * settings.ratePerUnit
    const pctInvested = plannedOpening > 0 ? amountInvested / plannedOpening : 0

    // Section 3 — Actual
    const actualReturn = tradeValueByDate.get(date) ?? 0
    const actualClosing = actualOpening + actualReturn
    const pctReturn = actualOpening > 0 ? actualReturn / actualOpening : 0

    days.push({
      date,
      tradeDayNumber: i + 1,
      block: bp.block,
      plannedOpening,
      expectedReturn,
      plannedClosing,
      lot,
      quantity,
      amountInvested,
      pctInvested,
      actualOpening,
      actualReturn,
      actualClosing,
      pctReturn,
      rulesFollowed: flagByDate.get(date) ?? null,
    })

    plannedOpening = plannedClosing
    actualOpening = actualClosing
  }

  return days
}

// ─── Headline numbers ─────────────────────────────────────────────────────────

export function computeTarget(blockPlans: BlockPlan[]): number {
  return blockPlans.reduce((sum, b) => sum + b.plannedBlockProfit, 0)
}

export function computeActual(trades: Trade[]): number {
  return trades.reduce((sum, t) => sum + tradeValue(t), 0)
}

// ─── Stats ────────────────────────────────────────────────────────────────────

export function computeStats(dayPlans: DayPlan[], blockPlans: BlockPlan[], dayFlags: DayFlag[]): Stats {
  const target = computeTarget(blockPlans)
  const actual = dayPlans.reduce((sum, d) => sum + d.actualReturn, 0)
  const achievedPct = target > 0 ? actual / target : 0

  const winDays = dayPlans.filter(d => d.actualReturn > 0)
  const lossDays = dayPlans.filter(d => d.actualReturn < 0)

  const winCount = winDays.length
  const lossCount = lossDays.length
  const hitRatio = winCount + lossCount > 0 ? winCount / (winCount + lossCount) : 0

  const mean = (arr: number[]) => arr.length > 0 ? arr.reduce((a, b) => a + b, 0) / arr.length : 0

  const avgWinningDay = mean(winDays.map(d => d.actualReturn))
  const avgLosingDay = mean(lossDays.map(d => d.actualReturn))
  const largestWinningDay = winDays.length > 0 ? Math.max(...winDays.map(d => d.actualReturn)) : 0
  const largestLosingDay = lossDays.length > 0 ? Math.min(...lossDays.map(d => d.actualReturn)) : 0

  // Streaks — breakeven/no-trade days don't break a streak
  let currentStreak = 0
  let longestWinStreak = 0
  let longestLossStreak = 0
  let runningWin = 0
  let runningLoss = 0

  for (const d of dayPlans) {
    if (d.actualReturn > 0) {
      runningWin++
      runningLoss = 0
      longestWinStreak = Math.max(longestWinStreak, runningWin)
    } else if (d.actualReturn < 0) {
      runningLoss++
      runningWin = 0
      longestLossStreak = Math.max(longestLossStreak, runningLoss)
    }
    // breakeven: carry current streak, reset neither counter
  }

  // Current streak: walk backwards from the last day with a non-zero return
  const lastSignificantDays = [...dayPlans].reverse()
  let cs = 0
  let streakDir = 0
  for (const d of lastSignificantDays) {
    if (d.actualReturn === 0) continue
    if (streakDir === 0) {
      streakDir = d.actualReturn > 0 ? 1 : -1
      cs = streakDir
    } else if ((d.actualReturn > 0 && streakDir > 0) || (d.actualReturn < 0 && streakDir < 0)) {
      cs += streakDir
    } else {
      break
    }
  }
  currentStreak = cs

  // Drawdown
  let peak = 0
  let maxDrawdown = 0
  let currentDrawdown = 0

  if (dayPlans.length > 0) {
    peak = dayPlans[0].actualOpening
    for (const d of dayPlans) {
      if (d.actualClosing > peak) peak = d.actualClosing
      const dd = peak > 0 ? (peak - d.actualClosing) / peak : 0
      if (dd > maxDrawdown) maxDrawdown = dd
    }
    const lastClosing = dayPlans[dayPlans.length - 1].actualClosing
    currentDrawdown = peak > 0 ? (peak - lastClosing) / peak : 0
  }

  // Discipline
  const answered = dayFlags.filter(f => f.rulesFollowed !== null)
  const yesCount = answered.filter(f => f.rulesFollowed === true).length
  const rulesFollowedPct = answered.length > 0 ? yesCount / answered.length : 0

  return {
    totalActual: actual,
    totalTarget: target,
    achievedPct,
    winningDays: winCount,
    losingDays: lossCount,
    hitRatio,
    avgWinningDay,
    avgLosingDay,
    largestWinningDay,
    largestLosingDay,
    longestWinStreak,
    longestLossStreak,
    currentStreak,
    currentDrawdown,
    maxDrawdown,
    rulesFollowedPct,
  }
}

// ─── Monthly summary ───────────────────────────────────────────────────────────

export function buildMonthlySummary(dayPlans: DayPlan[], dayFlags: DayFlag[]): MonthSummary[] {
  const flagByDate = new Map<string, boolean | null>()
  for (const f of dayFlags) flagByDate.set(f.date, f.rulesFollowed)

  const buckets = new Map<string, DayPlan[]>()
  for (const d of dayPlans) {
    const key = d.date.slice(0, 7) // 'YYYY-MM'
    const bucket = buckets.get(key) ?? []
    bucket.push(d)
    buckets.set(key, bucket)
  }

  const months: MonthSummary[] = []
  for (const [month, days] of buckets) {
    const date = parseISO(month + '-01')
    const label = format(date, 'MMM yyyy')
    const wins = days.filter(d => d.actualReturn > 0)
    const losses = days.filter(d => d.actualReturn < 0)
    const totalReturn = days.reduce((s, d) => s + d.actualReturn, 0)
    const hitRatio = wins.length + losses.length > 0 ? wins.length / (wins.length + losses.length) : 0
    const returns = days.map(d => d.actualReturn)
    const bestDay = returns.length > 0 ? Math.max(...returns) : 0
    const worstDay = returns.length > 0 ? Math.min(...returns) : 0

    const monthFlags = days.map(d => flagByDate.get(d.date) ?? null).filter(f => f !== null) as boolean[]
    const rulesFollowedPct = monthFlags.length > 0 ? monthFlags.filter(Boolean).length / monthFlags.length : 0

    months.push({
      month,
      label,
      tradingDays: days.length,
      totalReturn,
      winningDays: wins.length,
      losingDays: losses.length,
      hitRatio,
      bestDay,
      worstDay,
      rulesFollowedPct,
    })
  }

  return months
}

// ─── Equity curve ──────────────────────────────────────────────────────────────

export function buildEquityCurve(dayPlans: DayPlan[]): EquityPoint[] {
  return dayPlans.map(d => ({
    date: d.date,
    planned: d.plannedClosing,
    actual: d.actualClosing,
  }))
}
