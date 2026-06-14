import { useState } from 'react'
import { useStore } from '../store/store'
import { fmt } from '../utils/format'
import type { Trade } from '../engine/types'

const SCRIPTS = ['NIFTY', 'BANKNIFTY', 'FINNIFTY', 'MIDCPNIFTY', 'SENSEX']
const SETUPS = ['Breakout', 'Reversal', 'Trend', 'Range', 'News', 'Scalp', 'Other'] as const

const EMPTY: Omit<Trade, 'id'> = {
  buyDate: new Date().toISOString().slice(0, 10),
  sellDate: new Date().toISOString().slice(0, 10),
  option: 'CE',
  script: 'NIFTY',
  qty: 0,
  buy: 0,
  sell: 0,
  setup: undefined,
  notes: '',
}


function TradeForm({
  initial,
  onSave,
  onCancel,
}: {
  initial: Omit<Trade, 'id'>
  onSave: (t: Omit<Trade, 'id'>) => void
  onCancel: () => void
}) {
  const [form, setForm] = useState(initial)
  const set = (field: keyof typeof form, value: unknown) =>
    setForm((f) => ({ ...f, [field]: value }))

  const pts = form.sell - form.buy
  const pnl = pts * form.qty

  return (
    <div className="bg-white border border-gray-200 rounded-xl p-5 space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <label className="flex flex-col gap-1">
          <span className="text-xs text-gray-500">Buy Date</span>
          <input type="date" value={form.buyDate} onChange={(e) => set('buyDate', e.target.value)}
            className="border border-gray-200 rounded-md px-3 py-1.5 text-sm" />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-xs text-gray-500">Sell Date</span>
          <input type="date" value={form.sellDate} onChange={(e) => set('sellDate', e.target.value)}
            className="border border-gray-200 rounded-md px-3 py-1.5 text-sm" />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-xs text-gray-500">Script</span>
          <input list="script-list" value={form.script}
            onChange={(e) => set('script', e.target.value.toUpperCase())}
            className="border border-gray-200 rounded-md px-3 py-1.5 text-sm" />
          <datalist id="script-list">
            {SCRIPTS.map((s) => <option key={s} value={s} />)}
          </datalist>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-xs text-gray-500">Option</span>
          <select value={form.option} onChange={(e) => set('option', e.target.value as 'CE' | 'PE' | 'FUT')}
            className="border border-gray-200 rounded-md px-3 py-1.5 text-sm bg-white">
            <option>CE</option>
            <option>PE</option>
            <option>FUT</option>
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-xs text-gray-500">Qty</span>
          <input type="number" value={form.qty} min={0}
            onChange={(e) => set('qty', Number(e.target.value))}
            className="border border-gray-200 rounded-md px-3 py-1.5 text-sm" />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-xs text-gray-500">Buy Price</span>
          <input type="number" value={form.buy} min={0}
            onChange={(e) => set('buy', Number(e.target.value))}
            className="border border-gray-200 rounded-md px-3 py-1.5 text-sm" />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-xs text-gray-500">Sell Price</span>
          <input type="number" value={form.sell} min={0}
            onChange={(e) => set('sell', Number(e.target.value))}
            className="border border-gray-200 rounded-md px-3 py-1.5 text-sm" />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-xs text-gray-500">Setup</span>
          <select value={form.setup ?? ''} onChange={(e) => set('setup', e.target.value || undefined)}
            className="border border-gray-200 rounded-md px-3 py-1.5 text-sm bg-white">
            <option value="">— none —</option>
            {SETUPS.map((s) => <option key={s}>{s}</option>)}
          </select>
        </label>
      </div>
      <label className="flex flex-col gap-1">
        <span className="text-xs text-gray-500">Notes</span>
        <input type="text" value={form.notes ?? ''} placeholder="Optional notes…"
          onChange={(e) => set('notes', e.target.value)}
          className="border border-gray-200 rounded-md px-3 py-1.5 text-sm w-full" />
      </label>
      {form.qty > 0 && (
        <p className="text-sm text-gray-500">
          Points: <span className={pts >= 0 ? 'text-emerald-600 font-medium' : 'text-red-500 font-medium'}>{pts >= 0 ? '+' : ''}{pts}</span>
          &nbsp;· P&amp;L: <span className={pnl >= 0 ? 'text-emerald-600 font-medium' : 'text-red-500 font-medium'}>{fmt.inr(pnl)}</span>
        </p>
      )}
      <div className="flex gap-2">
        <button onClick={() => onSave(form)}
          className="px-4 py-2 bg-indigo-600 text-white rounded-md text-sm font-medium hover:bg-indigo-700">
          Save
        </button>
        <button onClick={onCancel}
          className="px-4 py-2 bg-gray-100 text-gray-700 rounded-md text-sm font-medium hover:bg-gray-200">
          Cancel
        </button>
      </div>
    </div>
  )
}

export function Trades() {
  const { trades, addTrade, updateTrade, deleteTrade } = useStore()
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<Trade | null>(null)

  const sorted = [...trades].sort((a, b) => b.sellDate.localeCompare(a.sellDate))

  const handleAdd = (t: Omit<Trade, 'id'>) => {
    addTrade({ ...t, id: crypto.randomUUID() })
    setAdding(false)
  }

  const handleUpdate = (t: Omit<Trade, 'id'>) => {
    if (!editing) return
    updateTrade({ ...t, id: editing.id })
    setEditing(null)
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold text-gray-900">Trades</h1>
        {!adding && !editing && (
          <button onClick={() => setAdding(true)}
            className="px-4 py-2 bg-indigo-600 text-white rounded-md text-sm font-medium hover:bg-indigo-700">
            + Add Trade
          </button>
        )}
      </div>

      {adding && (
        <TradeForm initial={EMPTY} onSave={handleAdd} onCancel={() => setAdding(false)} />
      )}

      {trades.length === 0 && !adding ? (
        <p className="text-sm text-gray-400">No trades yet.</p>
      ) : (
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr className="text-left text-gray-500">
                <th className="px-4 py-2.5 font-medium">Date</th>
                <th className="px-4 py-2.5 font-medium">Script</th>
                <th className="px-4 py-2.5 font-medium">Option</th>
                <th className="px-4 py-2.5 font-medium text-right">Qty</th>
                <th className="px-4 py-2.5 font-medium text-right">Buy</th>
                <th className="px-4 py-2.5 font-medium text-right">Sell</th>
                <th className="px-4 py-2.5 font-medium text-right">Points</th>
                <th className="px-4 py-2.5 font-medium text-right">P&amp;L</th>
                <th className="px-4 py-2.5 font-medium">Setup</th>
                <th className="px-4 py-2.5 font-medium"></th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((t) => {
                const pts = t.sell - t.buy
                const pnl = pts * t.qty
                if (editing?.id === t.id) {
                  return (
                    <tr key={t.id}>
                      <td colSpan={10} className="p-2">
                        <TradeForm initial={t} onSave={handleUpdate} onCancel={() => setEditing(null)} />
                      </td>
                    </tr>
                  )
                }
                return (
                  <tr key={t.id} className="border-t border-gray-100 hover:bg-gray-50">
                    <td className="px-4 py-2.5 text-gray-600">{t.sellDate}</td>
                    <td className="px-4 py-2.5 font-medium">{t.script}</td>
                    <td className="px-4 py-2.5">{t.option}</td>
                    <td className="px-4 py-2.5 text-right">{t.qty}</td>
                    <td className="px-4 py-2.5 text-right text-gray-600">{t.buy}</td>
                    <td className="px-4 py-2.5 text-right text-gray-600">{t.sell}</td>
                    <td className={`px-4 py-2.5 text-right font-medium ${pts >= 0 ? 'text-emerald-600' : 'text-red-500'}`}>
                      {pts >= 0 ? '+' : ''}{pts}
                    </td>
                    <td className={`px-4 py-2.5 text-right font-medium ${pnl >= 0 ? 'text-emerald-600' : 'text-red-500'}`}>
                      {fmt.inr(pnl)}
                    </td>
                    <td className="px-4 py-2.5 text-gray-500">{t.setup ?? '—'}</td>
                    <td className="px-4 py-2.5">
                      <div className="flex gap-2 justify-end">
                        <button onClick={() => setEditing(t)} className="text-indigo-600 hover:underline text-xs">Edit</button>
                        <button onClick={() => deleteTrade(t.id)} className="text-red-500 hover:underline text-xs">Delete</button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
