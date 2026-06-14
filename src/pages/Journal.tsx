import { useMemo, useState } from 'react'
import { useStore } from '../store/store'
import { buildDayPlans } from '../engine/engine'
import { fmt } from '../utils/format'
import { format, parseISO } from 'date-fns'

function NetPLInput({
  date,
  value,
  setNetPL,
}: {
  date: string
  value: number | undefined
  setNetPL: (date: string, v: number | undefined) => void
}) {
  const [local, setLocal] = useState(value !== undefined ? String(value) : '')

  const commit = () => {
    const n = parseFloat(local)
    setNetPL(date, isNaN(n) ? undefined : n)
  }

  return (
    <input
      type="number"
      value={local}
      onChange={(e) => setLocal(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }}
      placeholder="—"
      className="w-24 text-right text-xs border border-gray-200 rounded px-1.5 py-0.5 bg-white focus:outline-none focus:border-indigo-400 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
    />
  )
}

export function Journal() {
  const { settings, trades, dayFlags, setDayFlag, setNetPL } = useStore()

  const dayPlans = useMemo(
    () => buildDayPlans(settings, trades, dayFlags),
    [settings, trades, dayFlags],
  )

  const netPLMap = useMemo(
    () => Object.fromEntries(dayFlags.map((f) => [f.date, f.netPL])),
    [dayFlags],
  )

  return (
    <div className="space-y-5">
      <h1 className="text-xl font-semibold text-gray-900">Journal</h1>
      <div className="bg-white rounded-xl border border-gray-200 overflow-x-auto">
        <table className="w-full text-xs min-w-[1100px]">
          <thead className="bg-gray-50 border-b border-gray-200 text-gray-500">
            <tr>
              <th className="px-3 py-2.5 text-left font-medium">Day</th>
              <th className="px-3 py-2.5 text-left font-medium">Date</th>
              <th className="px-3 py-2.5 text-left font-medium">Block</th>
              {/* Planned */}
              <th className="px-3 py-2.5 text-right font-medium bg-indigo-50">Pl. Open</th>
              <th className="px-3 py-2.5 text-right font-medium bg-indigo-50">Exp. Return</th>
              <th className="px-3 py-2.5 text-right font-medium bg-indigo-50">Pl. Close</th>
              {/* Trade Plan */}
              <th className="px-3 py-2.5 text-right font-medium bg-amber-50">Lots</th>
              <th className="px-3 py-2.5 text-right font-medium bg-amber-50">Qty</th>
              <th className="px-3 py-2.5 text-right font-medium bg-amber-50">Invested</th>
              {/* Actual */}
              <th className="px-3 py-2.5 text-right font-medium bg-emerald-50">Act. Open</th>
              <th className="px-3 py-2.5 text-right font-medium bg-emerald-50">Gross Ret</th>
              <th className="px-3 py-2.5 text-right font-medium bg-emerald-50">Net P&L</th>
              <th className="px-3 py-2.5 text-right font-medium bg-emerald-50">Net Close</th>
              <th className="px-3 py-2.5 text-right font-medium bg-emerald-50">% Ret</th>
              {/* Discipline */}
              <th className="px-3 py-2.5 text-center font-medium">Rules ✓</th>
            </tr>
          </thead>
          <tbody>
            {dayPlans.map((d) => {
              const label = format(parseISO(d.date), 'dd MMM')
              const isWin = d.actualReturn > 0
              const isLoss = d.actualReturn < 0
              const netPL = netPLMap[d.date]
              const netClose = netPL !== undefined ? d.actualOpening + netPL : undefined
              const isNetWin = netPL !== undefined && netPL > 0
              const isNetLoss = netPL !== undefined && netPL < 0
              return (
                <tr key={d.date} className="border-t border-gray-100 hover:bg-gray-50">
                  <td className="px-3 py-2 text-gray-500">{d.tradeDayNumber}</td>
                  <td className="px-3 py-2 font-medium text-gray-700">{label}</td>
                  <td className="px-3 py-2 text-gray-500">B{d.block}</td>
                  {/* Planned */}
                  <td className="px-3 py-2 text-right bg-indigo-50/40 text-gray-600">{fmt.inr(d.plannedOpening)}</td>
                  <td className="px-3 py-2 text-right bg-indigo-50/40 text-indigo-600">{fmt.inr(d.expectedReturn)}</td>
                  <td className="px-3 py-2 text-right bg-indigo-50/40 text-gray-700">{fmt.inr(d.plannedClosing)}</td>
                  {/* Trade Plan */}
                  <td className="px-3 py-2 text-right bg-amber-50/40">{d.lot}</td>
                  <td className="px-3 py-2 text-right bg-amber-50/40">{d.quantity}</td>
                  <td className="px-3 py-2 text-right bg-amber-50/40 text-gray-600">{fmt.inr(d.amountInvested)}</td>
                  {/* Actual */}
                  <td className="px-3 py-2 text-right bg-emerald-50/40 text-gray-600">{fmt.inr(d.actualOpening)}</td>
                  <td className={`px-3 py-2 text-right bg-emerald-50/40 font-medium ${isWin ? 'text-emerald-600' : isLoss ? 'text-red-500' : 'text-gray-400'}`}>
                    {d.actualReturn !== 0 ? (d.actualReturn > 0 ? '+' : '') + fmt.inr(d.actualReturn) : '—'}
                  </td>
                  <td className="px-3 py-2 text-right bg-emerald-50/40">
                    <NetPLInput date={d.date} value={netPL} setNetPL={setNetPL} />
                  </td>
                  <td className={`px-3 py-2 text-right bg-emerald-50/40 font-medium ${isNetWin ? 'text-emerald-600' : isNetLoss ? 'text-red-500' : 'text-gray-400'}`}>
                    {netClose !== undefined ? fmt.inr(netClose) : '—'}
                  </td>
                  <td className={`px-3 py-2 text-right bg-emerald-50/40 text-xs ${isWin ? 'text-emerald-600' : isLoss ? 'text-red-500' : 'text-gray-400'}`}>
                    {d.actualReturn !== 0 ? fmt.pct(d.pctReturn) : '—'}
                  </td>
                  {/* Rules */}
                  <td className="px-3 py-2 text-center">
                    <select
                      value={d.rulesFollowed === null ? '' : d.rulesFollowed ? 'yes' : 'no'}
                      onChange={(e) => {
                        const v = e.target.value
                        setDayFlag(d.date, v === '' ? null : v === 'yes')
                      }}
                      className="text-xs border border-gray-200 rounded px-1.5 py-0.5 bg-white"
                    >
                      <option value="">—</option>
                      <option value="yes">✓ Yes</option>
                      <option value="no">✗ No</option>
                    </select>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
