import { useState } from 'react'
import { useStore } from '../store/store'
import type { AppState } from '../engine/types'

export function Settings() {
  const { settings, updateSettings, importState, resetToDefaults } = useStore()
  const [form, setForm] = useState(settings)
  const [lotSizeInput, setLotSizeInput] = useState(
    Object.entries(settings.lotSizes).map(([k, v]) => `${k}:${v}`).join(', ')
  )
  const [importError, setImportError] = useState('')
  const [saved, setSaved] = useState(false)

  const set = (field: keyof typeof form, value: unknown) =>
    setForm((f) => ({ ...f, [field]: value }))

  const parseLotSizes = (raw: string): Record<string, number> => {
    const result: Record<string, number> = {}
    for (const entry of raw.split(',')) {
      const [k, v] = entry.trim().split(':')
      if (k && v && !isNaN(Number(v))) result[k.trim().toUpperCase()] = Number(v)
    }
    return result
  }

  const handleSave = () => {
    updateSettings({ ...form, lotSizes: parseLotSizes(lotSizeInput) })
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
  }

  const handleExport = () => {
    const { settings: s, trades, dayFlags } = useStore.getState()
    const blob = new Blob([JSON.stringify({ settings: s, trades, dayFlags }, null, 2)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `trade-journal-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = (ev) => {
      try {
        const data = JSON.parse(ev.target?.result as string) as AppState
        importState(data)
        setImportError('')
      } catch {
        setImportError('Invalid JSON file.')
      }
    }
    reader.readAsText(file)
  }

  return (
    <div className="space-y-6 max-w-2xl">
      <h1 className="text-xl font-semibold text-gray-900">Settings</h1>

      <div className="bg-white rounded-xl border border-gray-200 p-5 space-y-4">
        <p className="text-xs font-medium text-gray-500 uppercase tracking-wide">Period</p>
        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1">
            <span className="text-xs text-gray-500">Start Date</span>
            <input type="date" value={form.startDate} onChange={(e) => set('startDate', e.target.value)}
              className="border border-gray-200 rounded-md px-3 py-1.5 text-sm" />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs text-gray-500">End Date</span>
            <input type="date" value={form.endDate} onChange={(e) => set('endDate', e.target.value)}
              className="border border-gray-200 rounded-md px-3 py-1.5 text-sm" />
          </label>
        </div>

        <p className="text-xs font-medium text-gray-500 uppercase tracking-wide pt-2">Capital</p>
        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1">
            <span className="text-xs text-gray-500">Initial Capital (₹)</span>
            <input type="number" value={form.initialCapital} min={0}
              onChange={(e) => set('initialCapital', Number(e.target.value))}
              className="border border-gray-200 rounded-md px-3 py-1.5 text-sm" />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs text-gray-500">Daily Target %</span>
            <input type="number" value={form.dailyTargetPct * 100} step={0.1} min={0} max={100}
              onChange={(e) => set('dailyTargetPct', Number(e.target.value) / 100)}
              className="border border-gray-200 rounded-md px-3 py-1.5 text-sm" />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs text-gray-500">Sessions per Block</span>
            <input type="number" value={form.sessionsPerBlock} min={1}
              onChange={(e) => set('sessionsPerBlock', Number(e.target.value))}
              className="border border-gray-200 rounded-md px-3 py-1.5 text-sm" />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs text-gray-500">Capital Bump %</span>
            <input type="number" value={form.capitalBumpPct * 100} step={1} min={0} max={100}
              onChange={(e) => set('capitalBumpPct', Number(e.target.value) / 100)}
              className="border border-gray-200 rounded-md px-3 py-1.5 text-sm" />
          </label>
        </div>

        <p className="text-xs font-medium text-gray-500 uppercase tracking-wide pt-2">Lots & Instruments</p>
        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1">
            <span className="text-xs text-gray-500">Base Lots</span>
            <input type="number" value={form.baseLots} min={1}
              onChange={(e) => set('baseLots', Number(e.target.value))}
              className="border border-gray-200 rounded-md px-3 py-1.5 text-sm" />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs text-gray-500">Default Lot Size (fallback)</span>
            <input type="number" value={form.defaultLotSize} min={1}
              onChange={(e) => set('defaultLotSize', Number(e.target.value))}
              className="border border-gray-200 rounded-md px-3 py-1.5 text-sm" />
          </label>
          <label className="col-span-2 flex flex-col gap-1">
            <span className="text-xs text-gray-500">Lot Sizes per Instrument (format: NIFTY:75, BANKNIFTY:30)</span>
            <input type="text" value={lotSizeInput}
              onChange={(e) => setLotSizeInput(e.target.value)}
              className="border border-gray-200 rounded-md px-3 py-1.5 text-sm" />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs text-gray-500">Planning Script (for journal projection)</span>
            <input type="text" value={form.planningScript}
              onChange={(e) => set('planningScript', e.target.value.toUpperCase())}
              className="border border-gray-200 rounded-md px-3 py-1.5 text-sm" />
          </label>
        </div>

        <p className="text-xs font-medium text-gray-500 uppercase tracking-wide pt-2">Rate</p>
        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1">
            <span className="text-xs text-gray-500">Points per Trade (plan)</span>
            <input type="number" value={form.pointsPerTrade} min={0}
              onChange={(e) => set('pointsPerTrade', Number(e.target.value))}
              className="border border-gray-200 rounded-md px-3 py-1.5 text-sm" />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs text-gray-500">Rate per Unit (₹)</span>
            <input type="number" value={form.ratePerUnit} min={0}
              onChange={(e) => set('ratePerUnit', Number(e.target.value))}
              className="border border-gray-200 rounded-md px-3 py-1.5 text-sm" />
          </label>
        </div>

        <div className="flex gap-2 pt-2">
          <button onClick={handleSave}
            className="px-4 py-2 bg-indigo-600 text-white rounded-md text-sm font-medium hover:bg-indigo-700">
            {saved ? '✓ Saved' : 'Save'}
          </button>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 p-5 space-y-3">
        <p className="text-xs font-medium text-gray-500 uppercase tracking-wide">Data</p>
        <div className="flex gap-3 flex-wrap">
          <button onClick={handleExport}
            className="px-4 py-2 bg-gray-100 text-gray-700 rounded-md text-sm font-medium hover:bg-gray-200">
            Export JSON
          </button>
          <label className="px-4 py-2 bg-gray-100 text-gray-700 rounded-md text-sm font-medium hover:bg-gray-200 cursor-pointer">
            Import JSON
            <input type="file" accept=".json" onChange={handleImport} className="hidden" />
          </label>
          <button onClick={() => { if (confirm('Reset all data to defaults?')) resetToDefaults() }}
            className="px-4 py-2 bg-red-50 text-red-600 rounded-md text-sm font-medium hover:bg-red-100">
            Reset All
          </button>
        </div>
        {importError && <p className="text-xs text-red-500">{importError}</p>}
        <p className="text-xs text-gray-400">Data is stored in your browser's localStorage. Export regularly to avoid data loss.</p>
      </div>
    </div>
  )
}
