import { useMemo, useState } from 'react'
import { useStore } from '../store/store'
import { buildBlockPlans, buildDayPlans, computeStats } from '../engine/engine'
import { fmt } from '../utils/format'
import type { DayFlag } from '../engine/types'

type ViewMode = 'gross' | 'net'

function Row({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="flex items-center justify-between py-3 border-b border-gray-100 last:border-0">
      <span className="text-sm text-gray-600">{label}</span>
      <div className="text-right">
        <span className="text-sm font-semibold text-gray-900">{value}</span>
        {sub && <span className="block text-xs text-gray-400">{sub}</span>}
      </div>
    </div>
  )
}

function computeNetStats(dayFlags: DayFlag[], initialCapital: number, target: number) {
  const netDays = dayFlags
    .filter((f): f is DayFlag & { netPL: number } => f.netPL !== undefined)
    .sort((a, b) => a.date.localeCompare(b.date))

  if (netDays.length === 0) return null

  const wins = netDays.filter(d => d.netPL > 0)
  const losses = netDays.filter(d => d.netPL < 0)
  const total = netDays.reduce((s, d) => s + d.netPL, 0)
  const winCount = wins.length
  const lossCount = losses.length
  const hitRatio = winCount + lossCount > 0 ? winCount / (winCount + lossCount) : 0
  const achievedPct = target > 0 ? total / target : 0

  const mean = (arr: number[]) => arr.length > 0 ? arr.reduce((a, b) => a + b, 0) / arr.length : 0
  const avgWin = mean(wins.map(d => d.netPL))
  const avgLoss = mean(losses.map(d => d.netPL))
  const largestWin = wins.length > 0 ? Math.max(...wins.map(d => d.netPL)) : 0
  const largestLoss = losses.length > 0 ? Math.min(...losses.map(d => d.netPL)) : 0

  // Streaks
  let longestWin = 0, longestLoss = 0, runW = 0, runL = 0
  for (const d of netDays) {
    if (d.netPL > 0) { runW++; runL = 0; longestWin = Math.max(longestWin, runW) }
    else if (d.netPL < 0) { runL++; runW = 0; longestLoss = Math.max(longestLoss, runL) }
  }

  // Current streak (walk backwards through netPL days)
  let cs = 0, streakDir = 0
  for (const d of [...netDays].reverse()) {
    if (d.netPL === 0) continue
    if (streakDir === 0) { streakDir = d.netPL > 0 ? 1 : -1; cs = streakDir }
    else if ((d.netPL > 0 && streakDir > 0) || (d.netPL < 0 && streakDir < 0)) cs += streakDir
    else break
  }

  // Drawdown from net equity curve
  let equity = initialCapital
  let peak = initialCapital
  let maxDD = 0
  for (const d of netDays) {
    equity += d.netPL
    if (equity > peak) peak = equity
    const dd = peak > 0 ? (peak - equity) / peak : 0
    if (dd > maxDD) maxDD = dd
  }
  const currentDD = peak > 0 ? (peak - equity) / peak : 0

  return {
    total, achievedPct, winCount, lossCount, hitRatio, daysTracked: netDays.length,
    avgWin, avgLoss, largestWin, largestLoss,
    longestWin, longestLoss, currentStreak: cs,
    maxDD, currentDD,
  }
}

export function Stats() {
  const { settings, trades, dayFlags } = useStore()
  const [view, setView] = useState<ViewMode>('gross')

  const stats = useMemo(() => {
    const blockPlans = buildBlockPlans(settings, trades)
    const dayPlans = buildDayPlans(settings, trades, dayFlags)
    return computeStats(dayPlans, blockPlans, dayFlags)
  }, [settings, trades, dayFlags])

  const netStats = useMemo(
    () => computeNetStats(dayFlags, settings.initialCapital, stats.totalTarget),
    [dayFlags, settings.initialCapital, stats.totalTarget],
  )

  const grossStreak = stats.currentStreak
  const grossStreakLabel = grossStreak === 0 ? '—' : grossStreak > 0 ? `+${grossStreak} winning` : `${grossStreak} losing`

  const netStreakRaw = netStats?.currentStreak ?? 0
  const netStreakLabel = netStreakRaw === 0 ? '—' : netStreakRaw > 0 ? `+${netStreakRaw} winning` : `${netStreakRaw} losing`

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h1 className="text-xl font-semibold text-gray-900">Stats</h1>
        <div className="flex gap-1 bg-gray-100 rounded-lg p-1">
          <button
            onClick={() => setView('gross')}
            className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
              view === 'gross' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            Gross
          </button>
          <button
            onClick={() => setView('net')}
            className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
              view === 'net' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            Net
          </button>
        </div>
      </div>

      {view === 'net' && !netStats && (
        <div className="text-sm text-gray-500 bg-gray-50 rounded-xl border border-gray-200 p-4">
          No net P&L entered yet — add values in the Journal page to see net stats.
        </div>
      )}

      {(view === 'gross' || netStats) && (
        <div className="grid md:grid-cols-2 gap-4">
          <div className="bg-white rounded-xl border border-gray-200 p-5">
            <p className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-3">Returns</p>
            <Row label="Target" value={fmt.inr(stats.totalTarget)} />
            {view === 'gross' ? (
              <>
                <Row label="Actual (Gross)" value={fmt.inr(stats.totalActual)} />
                <Row label="Achieved %" value={fmt.pct(stats.achievedPct)} />
                <Row label="Avg Winning Day" value={fmt.inr(stats.avgWinningDay)} />
                <Row label="Avg Losing Day" value={fmt.inr(stats.avgLosingDay)} />
                <Row label="Largest Win" value={fmt.inr(stats.largestWinningDay)} />
                <Row label="Largest Loss" value={fmt.inr(stats.largestLosingDay)} />
              </>
            ) : netStats ? (
              <>
                <Row label="Actual (Net)" value={fmt.inr(netStats.total)} />
                <Row label="Achieved %" value={fmt.pct(netStats.achievedPct)} />
                <Row label="Avg Winning Day" value={fmt.inr(netStats.avgWin)} />
                <Row label="Avg Losing Day" value={fmt.inr(netStats.avgLoss)} />
                <Row label="Largest Win" value={fmt.inr(netStats.largestWin)} />
                <Row label="Largest Loss" value={fmt.inr(netStats.largestLoss)} />
              </>
            ) : null}
          </div>

          <div className="bg-white rounded-xl border border-gray-200 p-5">
            <p className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-3">Consistency</p>
            {view === 'gross' ? (
              <>
                <Row label="Hit Ratio" value={fmt.pct(stats.hitRatio)} sub={`${stats.winningDays} wins, ${stats.losingDays} losses`} />
                <Row label="Longest Win Streak" value={`${stats.longestWinStreak} days`} />
                <Row label="Longest Loss Streak" value={`${stats.longestLossStreak} days`} />
                <Row label="Current Streak" value={grossStreakLabel} />
                <Row label="Current Drawdown" value={fmt.pct(stats.currentDrawdown)} />
                <Row label="Max Drawdown" value={fmt.pct(stats.maxDrawdown)} />
                <Row label="Discipline %" value={fmt.pct(stats.rulesFollowedPct)} />
              </>
            ) : netStats ? (
              <>
                <Row
                  label="Hit Ratio"
                  value={fmt.pct(netStats.hitRatio)}
                  sub={`${netStats.winCount} wins, ${netStats.lossCount} losses (${netStats.daysTracked} tracked)`}
                />
                <Row label="Longest Win Streak" value={`${netStats.longestWin} days`} />
                <Row label="Longest Loss Streak" value={`${netStats.longestLoss} days`} />
                <Row label="Current Streak" value={netStreakLabel} />
                <Row label="Current Drawdown" value={fmt.pct(netStats.currentDD)} />
                <Row label="Max Drawdown" value={fmt.pct(netStats.maxDD)} />
                <Row label="Discipline %" value={fmt.pct(stats.rulesFollowedPct)} />
              </>
            ) : null}
          </div>
        </div>
      )}
    </div>
  )
}
