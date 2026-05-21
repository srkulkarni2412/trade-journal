import { useMemo } from 'react'
import { useStore } from '../store/store'
import { buildBlockPlans, computeTarget } from '../engine/engine'
import { fmt } from '../utils/format'

export function CapitalPlan() {
  const { settings, trades } = useStore()

  const blockPlans = useMemo(
    () => buildBlockPlans(settings, trades),
    [settings, trades],
  )

  const target = computeTarget(blockPlans)

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold text-gray-900">Capital Plan</h1>
        <span className="text-sm text-gray-500">Target: <span className="font-semibold text-gray-900">{fmt.inr(target)}</span></span>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b border-gray-200 text-gray-500">
            <tr>
              <th className="px-4 py-2.5 text-left font-medium">Block</th>
              <th className="px-4 py-2.5 text-right font-medium">Sessions</th>
              {/* Planned */}
              <th className="px-4 py-2.5 text-right font-medium bg-indigo-50">Pl. Base</th>
              <th className="px-4 py-2.5 text-right font-medium bg-indigo-50">Daily Exp.</th>
              <th className="px-4 py-2.5 text-right font-medium bg-indigo-50">Block Profit</th>
              <th className="px-4 py-2.5 text-right font-medium bg-indigo-50">Bump (50%)</th>
              <th className="px-4 py-2.5 text-right font-medium bg-indigo-50">Lots</th>
              {/* Actual */}
              <th className="px-4 py-2.5 text-right font-medium bg-emerald-50">Act. Base</th>
              <th className="px-4 py-2.5 text-right font-medium bg-emerald-50">Act. Profit</th>
              <th className="px-4 py-2.5 text-right font-medium bg-emerald-50">Act. Bump</th>
            </tr>
          </thead>
          <tbody>
            {blockPlans.map((b) => (
              <tr key={b.block} className="border-t border-gray-100">
                <td className="px-4 py-2.5 font-medium">Block {b.block}</td>
                <td className="px-4 py-2.5 text-right text-gray-500">{b.sessionsInBlock}</td>
                <td className="px-4 py-2.5 text-right bg-indigo-50/30">{fmt.inr(b.plannedBase)}</td>
                <td className="px-4 py-2.5 text-right bg-indigo-50/30 text-indigo-600">{fmt.inr(b.plannedDailyExp)}</td>
                <td className="px-4 py-2.5 text-right bg-indigo-50/30 font-medium">{fmt.inr(b.plannedBlockProfit)}</td>
                <td className="px-4 py-2.5 text-right bg-indigo-50/30 text-gray-500">{fmt.inr(b.plannedBump)}</td>
                <td className="px-4 py-2.5 text-right bg-indigo-50/30">{b.lots}</td>
                <td className="px-4 py-2.5 text-right bg-emerald-50/30">{fmt.inr(b.actualBase)}</td>
                <td className={`px-4 py-2.5 text-right bg-emerald-50/30 font-medium ${b.actualProfit >= 0 ? 'text-emerald-600' : 'text-red-500'}`}>
                  {fmt.inr(b.actualProfit)}
                </td>
                <td className="px-4 py-2.5 text-right bg-emerald-50/30 text-gray-500">{fmt.inr(b.actualBump)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
