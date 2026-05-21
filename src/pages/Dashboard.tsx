import { useMemo } from 'react'
import { useStore } from '../store/store'
import { buildBlockPlans, buildDayPlans, computeStats, buildEquityCurve } from '../engine/engine'
import { fmt } from '../utils/format'
import { LineChart, Line, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer } from 'recharts'
import { format, parseISO } from 'date-fns'

function SummaryCard({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="bg-white rounded-xl border border-gray-200 p-5">
      <p className="text-xs text-gray-500 uppercase tracking-wide mb-1">{label}</p>
      <p className="text-2xl font-semibold text-gray-900">{value}</p>
      {sub && <p className="text-xs text-gray-400 mt-1">{sub}</p>}
    </div>
  )
}

export function Dashboard() {
  const { settings, trades, dayFlags } = useStore()

  const { blockPlans, dayPlans, stats, curve } = useMemo(() => {
    const blockPlans = buildBlockPlans(settings, trades)
    const dayPlans = buildDayPlans(settings, trades, dayFlags)
    const stats = computeStats(dayPlans, blockPlans, dayFlags)
    const curve = buildEquityCurve(dayPlans)
    return { blockPlans, dayPlans, stats, curve }
  }, [settings, trades, dayFlags])

  const chartData = curve.map(p => ({
    ...p,
    date: format(parseISO(p.date), 'd MMM'),
  }))

  const recentTrades = [...trades]
    .sort((a, b) => b.sellDate.localeCompare(a.sellDate))
    .slice(0, 5)

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold text-gray-900">Dashboard</h1>

      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
        <SummaryCard label="Target" value={fmt.inr(stats.totalTarget)} />
        <SummaryCard label="Actual" value={fmt.inr(stats.totalActual)} />
        <SummaryCard label="Achieved" value={fmt.pct(stats.achievedPct)} />
        <SummaryCard label="Hit Ratio" value={fmt.pct(stats.hitRatio)} sub={`${stats.winningDays}W / ${stats.losingDays}L`} />
        <SummaryCard
          label="Drawdown"
          value={fmt.pct(stats.currentDrawdown)}
          sub={`Max ${fmt.pct(stats.maxDrawdown)}`}
        />
      </div>

      <div className="bg-white rounded-xl border border-gray-200 p-5">
        <p className="text-sm font-medium text-gray-700 mb-4">Equity Curve</p>
        <ResponsiveContainer width="100%" height={240}>
          <LineChart data={chartData}>
            <XAxis dataKey="date" tick={{ fontSize: 11 }} />
            <YAxis tickFormatter={(v) => fmt.inr(v)} tick={{ fontSize: 11 }} width={90} />
            <Tooltip formatter={(v: number) => fmt.inr(v)} />
            <Legend />
            <Line type="monotone" dataKey="planned" stroke="#6366f1" dot={false} strokeWidth={1.5} name="Planned" />
            <Line type="monotone" dataKey="actual"  stroke="#10b981" dot={false} strokeWidth={1.5} name="Actual" />
          </LineChart>
        </ResponsiveContainer>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 p-5">
        <p className="text-sm font-medium text-gray-700 mb-3">Recent Trades</p>
        {recentTrades.length === 0 ? (
          <p className="text-sm text-gray-400">No trades yet. Add your first trade on the Trades page.</p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-gray-500 border-b border-gray-100">
                <th className="pb-2 font-medium">Date</th>
                <th className="pb-2 font-medium">Script</th>
                <th className="pb-2 font-medium">Option</th>
                <th className="pb-2 font-medium text-right">Qty</th>
                <th className="pb-2 font-medium text-right">Points</th>
                <th className="pb-2 font-medium text-right">P&amp;L</th>
              </tr>
            </thead>
            <tbody>
              {recentTrades.map((t) => {
                const pts = t.sell - t.buy
                const pnl = pts * t.qty
                return (
                  <tr key={t.id} className="border-b border-gray-50 last:border-0">
                    <td className="py-2 text-gray-600">{t.sellDate}</td>
                    <td className="py-2">{t.script}</td>
                    <td className="py-2">{t.option}</td>
                    <td className="py-2 text-right">{t.qty}</td>
                    <td className={`py-2 text-right ${pts >= 0 ? 'text-emerald-600' : 'text-red-500'}`}>{pts >= 0 ? '+' : ''}{pts}</td>
                    <td className={`py-2 text-right font-medium ${pnl >= 0 ? 'text-emerald-600' : 'text-red-500'}`}>{fmt.inr(pnl)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
