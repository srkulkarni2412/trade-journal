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

  // Net P&L per month from dayFlags
  const netByMonth = useMemo(() => {
    const map = new Map<string, number>()
    dayFlags.forEach(f => {
      if (f.netPL === undefined) return
      const month = f.date.slice(0, 7)
      map.set(month, (map.get(month) ?? 0) + f.netPL)
    })
    return map
  }, [dayFlags])

  const hasNet = netByMonth.size > 0

  const totals = useMemo(() => {
    let netTotal: number | undefined
    if (hasNet) {
      netTotal = 0
      for (const v of netByMonth.values()) netTotal += v
    }
    return {
      tradingDays: months.reduce((s, m) => s + m.tradingDays, 0),
      totalReturn: months.reduce((s, m) => s + m.totalReturn, 0),
      winningDays: months.reduce((s, m) => s + m.winningDays, 0),
      losingDays: months.reduce((s, m) => s + m.losingDays, 0),
      netTotal,
    }
  }, [months, netByMonth, hasNet])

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
              <th className="px-4 py-2.5 text-right font-medium">Gross Return</th>
              {hasNet && <th className="px-4 py-2.5 text-right font-medium">Net P&L</th>}
              <th className="px-4 py-2.5 text-right font-medium">Wins</th>
              <th className="px-4 py-2.5 text-right font-medium">Losses</th>
              <th className="px-4 py-2.5 text-right font-medium">Hit %</th>
              <th className="px-4 py-2.5 text-right font-medium">Best Day</th>
              <th className="px-4 py-2.5 text-right font-medium">Worst Day</th>
              <th className="px-4 py-2.5 text-right font-medium">Rules %</th>
            </tr>
          </thead>
          <tbody>
            {months.map((m) => {
              const net = netByMonth.get(m.month)
              return (
                <tr key={m.month} className="border-t border-gray-100">
                  <td className="px-4 py-2.5 font-medium">{m.label}</td>
                  <td className="px-4 py-2.5 text-right text-gray-500">{m.tradingDays}</td>
                  <td className={`px-4 py-2.5 text-right font-medium ${m.totalReturn >= 0 ? 'text-emerald-600' : 'text-red-500'}`}>
                    {fmt.inr(m.totalReturn)}
                  </td>
                  {hasNet && (
                    <td className={`px-4 py-2.5 text-right font-medium ${net === undefined ? 'text-gray-300' : net >= 0 ? 'text-emerald-600' : 'text-red-500'}`}>
                      {net !== undefined ? fmt.inr(net) : '—'}
                    </td>
                  )}
                  <td className="px-4 py-2.5 text-right text-emerald-600">{m.winningDays}</td>
                  <td className="px-4 py-2.5 text-right text-red-500">{m.losingDays}</td>
                  <td className="px-4 py-2.5 text-right">{fmt.pct(m.hitRatio)}</td>
                  <td className="px-4 py-2.5 text-right text-emerald-600">{fmt.inr(m.bestDay)}</td>
                  <td className="px-4 py-2.5 text-right text-red-500">{fmt.inr(m.worstDay)}</td>
                  <td className="px-4 py-2.5 text-right">{m.rulesFollowedPct > 0 ? fmt.pct(m.rulesFollowedPct) : '—'}</td>
                </tr>
              )
            })}
          </tbody>
          <tfoot className="bg-gray-50 border-t-2 border-gray-200 font-semibold">
            <tr>
              <td className="px-4 py-2.5">Total</td>
              <td className="px-4 py-2.5 text-right">{totals.tradingDays}</td>
              <td className={`px-4 py-2.5 text-right ${totals.totalReturn >= 0 ? 'text-emerald-600' : 'text-red-500'}`}>
                {fmt.inr(totals.totalReturn)}
              </td>
              {hasNet && (
                <td className={`px-4 py-2.5 text-right ${(totals.netTotal ?? 0) >= 0 ? 'text-emerald-600' : 'text-red-500'}`}>
                  {totals.netTotal !== undefined ? fmt.inr(totals.netTotal) : '—'}
                </td>
              )}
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
