import { useMemo, useState } from 'react'
import { useStore } from '../store/store'
import { buildBlockPlans, buildDayPlans, computeStats, buildEquityCurve } from '../engine/engine'
import { fmt } from '../utils/format'
import { LineChart, Line, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer, ReferenceLine } from 'recharts'
import { format, parseISO } from 'date-fns'

type ViewMode = 'gross' | 'net'

function KPICard({ label, value, sub, color = 'text-gray-900' }: {
  label: string; value: string; sub?: string; color?: string
}) {
  return (
    <div className="bg-white rounded-xl border border-gray-200 p-5">
      <p className="text-xs text-gray-500 uppercase tracking-wide mb-1">{label}</p>
      <p className={`text-2xl font-semibold ${color}`}>{value}</p>
      {sub && <p className="text-xs text-gray-400 mt-1">{sub}</p>}
    </div>
  )
}

export function Dashboard() {
  const { settings, trades, dayFlags } = useStore()
  const [view, setView] = useState<ViewMode>('gross')

  const { stats, curve } = useMemo(() => {
    const blockPlans = buildBlockPlans(settings, trades)
    const dayPlans = buildDayPlans(settings, trades, dayFlags)
    const stats = computeStats(dayPlans, blockPlans, dayFlags)
    const curve = buildEquityCurve(dayPlans)
    return { stats, curve }
  }, [settings, trades, dayFlags])

  // Net P&L map from dayFlags
  const netByDate = useMemo(() => {
    const m = new Map<string, number>()
    dayFlags.forEach(f => { if (f.netPL != null) m.set(f.date, f.netPL) })
    return m
  }, [dayFlags])

  const hasNet = netByDate.size > 0
  const netTotal = useMemo(() => [...netByDate.values()].reduce((s, v) => s + v, 0), [netByDate])
  const grossTotal = stats.totalActual
  const chargesPaid = grossTotal - netTotal

  // Chart data — merge gross curve + net cumulative
  const chartData = useMemo(() => {
    let netCap = settings.initialCapital
    return curve.map(p => {
      const netPL = netByDate.get(p.date)
      let netVal: number | null = null
      if (netPL != null) {
        netCap += netPL
        netVal = Math.round(netCap)
      }
      return {
        date: format(parseISO(p.date), 'd MMM'),
        planned: p.planned,
        gross: p.actual,
        net: netVal,
      }
    })
  }, [curve, netByDate, settings.initialCapital])

  const recentTrades = [...trades]
    .sort((a, b) => b.sellDate.localeCompare(a.sellDate))
    .slice(0, 5)

  const grossReturn = settings.initialCapital > 0 ? grossTotal / settings.initialCapital : 0
  const netReturn   = settings.initialCapital > 0 ? netTotal   / settings.initialCapital : 0

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h1 className="text-xl font-semibold text-gray-900">Dashboard</h1>

        {/* View tabs */}
        <div className="flex gap-1 bg-gray-100 rounded-lg p-1">
          <button
            onClick={() => setView('gross')}
            className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
              view === 'gross' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            📊 Gross
          </button>
          <button
            onClick={() => setView('net')}
            className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
              view === 'net' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            ✅ Net {!hasNet && <span className="text-xs text-gray-400 ml-1">(no data)</span>}
          </button>
        </div>
      </div>

      {/* KPIs */}
      {view === 'gross' ? (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
          <KPICard label="Target"    value={fmt.inr(stats.totalTarget)} />
          <KPICard label="Gross P&L" value={fmt.inr(grossTotal)}
            color={grossTotal >= 0 ? 'text-emerald-600' : 'text-red-500'} />
          <KPICard label="Return"    value={fmt.pct(grossReturn)}
            color={grossReturn >= 0 ? 'text-emerald-600' : 'text-red-500'} />
          <KPICard label="Hit Ratio" value={fmt.pct(stats.hitRatio)}
            sub={`${stats.winningDays}W / ${stats.losingDays}L`} />
          <KPICard label="Drawdown"  value={fmt.pct(stats.currentDrawdown)}
            sub={`Max ${fmt.pct(stats.maxDrawdown)}`} />
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
          <KPICard label="Net P&L"      value={hasNet ? fmt.inr(netTotal) : '—'}
            color={!hasNet ? 'text-gray-400' : netTotal >= 0 ? 'text-emerald-600' : 'text-red-500'} />
          <KPICard label="Net Return"   value={hasNet ? fmt.pct(netReturn) : '—'}
            color={!hasNet ? 'text-gray-400' : netReturn >= 0 ? 'text-emerald-600' : 'text-red-500'}
            sub={hasNet ? `${netByDate.size} days entered` : 'Enter net P&L in Journal'} />
          <KPICard label="Charges Paid" value={hasNet ? fmt.inr(-Math.abs(chargesPaid)) : '—'}
            color="text-orange-500"
            sub={hasNet && grossTotal !== 0 ? `${(Math.abs(chargesPaid) / Math.abs(grossTotal) * 100).toFixed(1)}% of gross` : undefined} />
          <KPICard label="Hit Ratio"    value={fmt.pct(stats.hitRatio)}
            sub={`${stats.winningDays}W / ${stats.losingDays}L`} />
          <KPICard label="Drawdown"     value={fmt.pct(stats.currentDrawdown)}
            sub={`Max ${fmt.pct(stats.maxDrawdown)}`} />
        </div>
      )}

      {/* Equity curve */}
      <div className="bg-white rounded-xl border border-gray-200 p-5">
        <div className="flex items-center justify-between mb-4">
          <p className="text-sm font-medium text-gray-700">
            Equity Curve
            <span className={`ml-2 text-xs font-normal px-2 py-0.5 rounded-full ${
              view === 'gross' ? 'bg-indigo-50 text-indigo-600' : 'bg-emerald-50 text-emerald-600'
            }`}>
              {view === 'gross' ? 'Gross' : 'Net (post charges)'}
            </span>
          </p>
        </div>
        <ResponsiveContainer width="100%" height={240}>
          <LineChart data={chartData}>
            <XAxis dataKey="date" tick={{ fontSize: 11 }} />
            <YAxis tickFormatter={(v) => fmt.inr(v)} tick={{ fontSize: 11 }} width={90} />
            <Tooltip formatter={(v) => (typeof v === 'number' ? fmt.inr(v) : String(v ?? ''))} />
            <ReferenceLine y={settings.initialCapital} stroke="#e5e7eb" strokeDasharray="4 4" />
            <Legend />
            <Line type="monotone" dataKey="planned" stroke="#6366f1" dot={false} strokeWidth={1.5}
              name="Planned" strokeDasharray={view === 'net' ? '4 3' : undefined} opacity={view === 'net' ? 0.4 : 1} />
            <Line type="monotone" dataKey="gross" stroke={view === 'net' ? '#94a3b8' : '#10b981'}
              dot={false} strokeWidth={view === 'net' ? 1 : 2}
              name="Gross" strokeDasharray={view === 'net' ? '3 3' : undefined} opacity={view === 'net' ? 0.5 : 1} />
            {view === 'net' && (
              <Line type="monotone" dataKey="net" stroke="#10b981" dot={false} strokeWidth={2}
                name="Net" connectNulls={false} />
            )}
          </LineChart>
        </ResponsiveContainer>
        {view === 'net' && !hasNet && (
          <p className="text-xs text-center text-gray-400 mt-2">
            No net P&L data yet. Enter daily net values in the Journal page to see the net equity curve.
          </p>
        )}
      </div>

      {/* Recent trades */}
      <div className="bg-white rounded-xl border border-gray-200 p-5">
        <p className="text-sm font-medium text-gray-700 mb-3">Recent Trades</p>
        {recentTrades.length === 0 ? (
          <p className="text-sm text-gray-400">
            No trades yet. Use{' '}
            <a href="/import" className="text-indigo-600 hover:underline">↑ Import</a> to load your Zerodha tradebook,
            or add trades manually on the Trades page.
          </p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-gray-500 border-b border-gray-100">
                <th className="pb-2 font-medium">Date</th>
                <th className="pb-2 font-medium">Script</th>
                <th className="pb-2 font-medium">Type</th>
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
                    <td className="py-2">
                      <span className={`text-xs font-semibold px-1.5 py-0.5 rounded ${
                        t.option === 'CE' ? 'bg-blue-50 text-blue-700' :
                        t.option === 'PE' ? 'bg-amber-50 text-amber-700' :
                        'bg-purple-50 text-purple-700'
                      }`}>{t.option}</span>
                    </td>
                    <td className="py-2 text-right">{t.qty}</td>
                    <td className={`py-2 text-right ${pts >= 0 ? 'text-emerald-600' : 'text-red-500'}`}>
                      {pts >= 0 ? '+' : ''}{pts.toFixed(2)}
                    </td>
                    <td className={`py-2 text-right font-medium ${pnl >= 0 ? 'text-emerald-600' : 'text-red-500'}`}>
                      {fmt.inr(pnl)}
                    </td>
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
