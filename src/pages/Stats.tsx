import { useMemo } from 'react'
import { useStore } from '../store/store'
import { buildBlockPlans, buildDayPlans, computeStats } from '../engine/engine'
import { fmt } from '../utils/format'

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

export function Stats() {
  const { settings, trades, dayFlags } = useStore()

  const stats = useMemo(() => {
    const blockPlans = buildBlockPlans(settings, trades)
    const dayPlans = buildDayPlans(settings, trades, dayFlags)
    return computeStats(dayPlans, blockPlans, dayFlags)
  }, [settings, trades, dayFlags])

  const streak = stats.currentStreak
  const streakLabel = streak === 0 ? '—' : streak > 0 ? `+${streak} winning` : `${streak} losing`

  return (
    <div className="space-y-5">
      <h1 className="text-xl font-semibold text-gray-900">Stats</h1>

      <div className="grid md:grid-cols-2 gap-4">
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <p className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-3">Returns</p>
          <Row label="Target" value={fmt.inr(stats.totalTarget)} />
          <Row label="Actual" value={fmt.inr(stats.totalActual)} />
          <Row label="Achieved %" value={fmt.pct(stats.achievedPct)} />
          <Row label="Avg Winning Day" value={fmt.inr(stats.avgWinningDay)} />
          <Row label="Avg Losing Day" value={fmt.inr(stats.avgLosingDay)} />
          <Row label="Largest Win" value={fmt.inr(stats.largestWinningDay)} />
          <Row label="Largest Loss" value={fmt.inr(stats.largestLosingDay)} />
        </div>

        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <p className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-3">Consistency</p>
          <Row label="Hit Ratio" value={fmt.pct(stats.hitRatio)} sub={`${stats.winningDays} wins, ${stats.losingDays} losses`} />
          <Row label="Longest Win Streak" value={`${stats.longestWinStreak} days`} />
          <Row label="Longest Loss Streak" value={`${stats.longestLossStreak} days`} />
          <Row label="Current Streak" value={streakLabel} />
          <Row label="Current Drawdown" value={fmt.pct(stats.currentDrawdown)} />
          <Row label="Max Drawdown" value={fmt.pct(stats.maxDrawdown)} />
          <Row label="Discipline %" value={fmt.pct(stats.rulesFollowedPct)} />
        </div>
      </div>
    </div>
  )
}
