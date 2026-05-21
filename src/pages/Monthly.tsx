import { useMemo } from 'react'
import { useStore } from '../store/store'
import { buildDayPlans, buildMonthlySummary } from '../engine/engine'
import { fmt } from '../utils/format'

export function Monthly() {
  const { settings, trades, dayFlags } = useStore()

  const months = useMemo(() => {
    const dayPlans = buildDayPlans(settings, trades, dayFlags)
    return buildMonthlySummary(dayPlans, dayFlags)
  }, [settings, trades, dayFlags])

  const totals = useMemo(() => ({
    tradingDays: months.reduce((s, m) => s + m.tradingDays, 0),
    totalReturn: months.reduce((s, m) => s + m.totalReturn, 0),
    winningDays: months.reduce((s, m) => s + m.winningDays, 0),
    losingDays: months.reduce((s, m) => s + m.losingDays, 0),
  }), [months])

  const totalHitRatio = totals.winningDays + totals.losingDays > 0
    ? totals.winningDays / (totals.winningDays + totals.losingDays)
    : 0

  return (
    <div className="space-y-5">
      <h1 className="text-xl font-semibold text-gray-900">Monthly</h1>

      <div className="bg-white rounded-xl border border-gray-200 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b border-gray-200 text-gray-500">
            <tr>
              <th className="px-4 py-2.5 text-left font-medium">Month</th>
              <th className="px-4 py-2.5 text-right font-medium">Days</th>
              <th className="px-4 py-2.5 text-right font-medium">Total Return</th>
              <th className="px-4 py-2.5 text-right font-medium">Wins</th>
              <th className="px-4 py-2.5 text-right font-medium">Losses</th>
              <th className="px-4 py-2.5 text-right font-medium">Hit %</th>
              <th className="px-4 py-2.5 text-right font-medium">Best Day</th>
              <th className="px-4 py-2.5 text-right font-medium">Worst Day</th>
              <th className="px-4 py-2.5 text-right font-medium">Rules %</th>
            </tr>
          </thead>
          <tbody>
            {months.map((m) => (
              <tr key={m.month} className="border-t border-gray-100">
                <td className="px-4 py-2.5 font-medium">{m.label}</td>
                <td className="px-4 py-2.5 text-right text-gray-500">{m.tradingDays}</td>
                <td className={`px-4 py-2.5 text-right font-medium ${m.totalReturn >= 0 ? 'text-emerald-600' : 'text-red-500'}`}>
                  {fmt.inr(m.totalReturn)}
                </td>
                <td className="px-4 py-2.5 text-right text-emerald-600">{m.winningDays}</td>
                <td className="px-4 py-2.5 text-right text-red-500">{m.losingDays}</td>
                <td className="px-4 py-2.5 text-right">{fmt.pct(m.hitRatio)}</td>
                <td className="px-4 py-2.5 text-right text-emerald-600">{fmt.inr(m.bestDay)}</td>
                <td className="px-4 py-2.5 text-right text-red-500">{fmt.inr(m.worstDay)}</td>
                <td className="px-4 py-2.5 text-right">{m.rulesFollowedPct > 0 ? fmt.pct(m.rulesFollowedPct) : '—'}</td>
              </tr>
            ))}
          </tbody>
          <tfoot className="bg-gray-50 border-t-2 border-gray-200 font-semibold">
            <tr>
              <td className="px-4 py-2.5">Total</td>
              <td className="px-4 py-2.5 text-right">{totals.tradingDays}</td>
              <td className={`px-4 py-2.5 text-right ${totals.totalReturn >= 0 ? 'text-emerald-600' : 'text-red-500'}`}>
                {fmt.inr(totals.totalReturn)}
              </td>
              <td className="px-4 py-2.5 text-right text-emerald-600">{totals.winningDays}</td>
              <td className="px-4 py-2.5 text-right text-red-500">{totals.losingDays}</td>
              <td className="px-4 py-2.5 text-right">{fmt.pct(totalHitRatio)}</td>
              <td colSpan={3} />
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  )
}
