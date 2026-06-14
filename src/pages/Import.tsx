import { useCallback, useRef, useState } from 'react'
import { useStore } from '../store/store'
import { parseTradebook } from '../engine/tradebook'
import { fifoMatch, aggregatePairs, type TradeImportRow } from '../engine/fifo'
import { fmt } from '../utils/format'

type ImportMode = 'replace' | 'append'
type Stage = 'idle' | 'parsing' | 'preview' | 'done'

const SUGGESTION_SCRIPTS = ['NIFTY', 'BANKNIFTY', 'FINNIFTY', 'MIDCPNIFTY', 'SENSEX']

export function Import() {
  const { settings, bulkImportTrades } = useStore()
  const [stage, setStage] = useState<Stage>('idle')
  const [error, setError] = useState<string | null>(null)
  const [warnings, setWarnings] = useState<string[]>([])
  const [rows, setRows] = useState<TradeImportRow[]>([])
  const [mode, setMode] = useState<ImportMode>('replace')
  const [startDate, setStartDate] = useState(settings.startDate)
  const [dragging, setDragging] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const processFile = useCallback(async (file: File) => {
    setError(null)
    setWarnings([])
    setStage('parsing')
    try {
      const { executions, warnings: w } = await parseTradebook(file)
      const pairs = fifoMatch(executions)
      const matched = aggregatePairs(pairs, startDate || undefined)
      setWarnings(w)
      setRows(matched)
      setStage('preview')
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
      setStage('idle')
    }
  }, [startDate])

  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setDragging(false)
    const file = e.dataTransfer.files[0]
    if (file) processFile(file)
  }, [processFile])

  const onFileChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) processFile(file)
    e.target.value = ''
  }, [processFile])

  const handleConfirm = () => {
    bulkImportTrades(rows, mode)
    setStage('done')
  }

  const handleReset = () => {
    setStage('idle')
    setRows([])
    setWarnings([])
    setError(null)
  }

  // ── Summary stats ──
  const grossTotal = rows.reduce((s, r) => s + (r.sell - r.buy) * r.qty, 0)
  const wins = rows.filter(r => (r.sell - r.buy) * r.qty > 0).length
  const dateRange = rows.length > 0
    ? `${rows[0].closeDate} → ${rows[rows.length - 1].closeDate}`
    : ''

  return (
    <div className="space-y-6 max-w-5xl">
      <h1 className="text-xl font-semibold text-gray-900">Import Tradebook</h1>

      {stage === 'done' ? (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-6 text-center space-y-3">
          <p className="text-2xl">✅</p>
          <p className="font-semibold text-emerald-800">{rows.length} trades imported successfully</p>
          <button onClick={handleReset} className="px-4 py-2 bg-emerald-600 text-white rounded-md text-sm font-medium hover:bg-emerald-700">
            Import Another File
          </button>
        </div>
      ) : (
        <>
          {/* Config row */}
          <div className="flex flex-wrap gap-4 items-end">
            <label className="flex flex-col gap-1">
              <span className="text-xs text-gray-500 font-medium">Filter trades from date</span>
              <input
                type="date"
                value={startDate}
                onChange={e => setStartDate(e.target.value)}
                disabled={stage !== 'idle'}
                className="border border-gray-200 rounded-md px-3 py-1.5 text-sm disabled:opacity-50"
              />
            </label>
            <div className="flex flex-col gap-1">
              <span className="text-xs text-gray-500 font-medium">Import mode</span>
              <div className="flex gap-1 bg-gray-100 rounded-lg p-1">
                {(['replace', 'append'] as ImportMode[]).map(m => (
                  <button
                    key={m}
                    onClick={() => setMode(m)}
                    className={`px-3 py-1 rounded-md text-sm font-medium transition-colors ${
                      mode === m ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'
                    }`}
                  >
                    {m === 'replace' ? 'Replace existing' : 'Append to existing'}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Drop zone */}
          {stage === 'idle' && (
            <div
              onDragOver={e => { e.preventDefault(); setDragging(true) }}
              onDragLeave={() => setDragging(false)}
              onDrop={onDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`border-2 border-dashed rounded-xl p-12 text-center cursor-pointer transition-colors ${
                dragging
                  ? 'border-indigo-400 bg-indigo-50'
                  : 'border-gray-300 hover:border-indigo-300 hover:bg-gray-50'
              }`}
            >
              <p className="text-3xl mb-3">📂</p>
              <p className="font-medium text-gray-700 mb-1">Drop your Zerodha F&O tradebook here</p>
              <p className="text-sm text-gray-400">or click to browse — accepts .xlsx files</p>
              <input ref={fileInputRef} type="file" accept=".xlsx,.xls" className="hidden" onChange={onFileChange} />
            </div>
          )}

          {stage === 'parsing' && (
            <div className="border border-gray-200 rounded-xl p-12 text-center text-gray-500">
              <div className="animate-spin text-3xl mb-3">⏳</div>
              <p className="text-sm">Running FIFO matching…</p>
            </div>
          )}

          {error && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-sm text-red-700">{error}</div>
          )}

          {/* Preview */}
          {stage === 'preview' && (
            <div className="space-y-4">
              {warnings.map((w, i) => (
                <div key={i} className="bg-amber-50 border border-amber-200 rounded-lg px-4 py-2.5 text-sm text-amber-700">⚠️ {w}</div>
              ))}

              {/* Summary cards */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  { label: 'Trades matched', value: String(rows.length) },
                  { label: 'Date range', value: dateRange },
                  { label: 'Gross P&L', value: fmt.inr(grossTotal), color: grossTotal >= 0 ? 'text-emerald-600' : 'text-red-500' },
                  { label: 'Win trades', value: `${wins} / ${rows.length}` },
                ].map(c => (
                  <div key={c.label} className="bg-white border border-gray-200 rounded-lg p-4">
                    <p className="text-xs text-gray-400 mb-1">{c.label}</p>
                    <p className={`font-semibold text-sm ${c.color ?? 'text-gray-900'}`}>{c.value}</p>
                  </div>
                ))}
              </div>

              {/* Trade table */}
              <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
                <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between">
                  <p className="text-sm font-medium text-gray-700">Preview ({rows.length} trades)</p>
                  <span className="text-xs text-gray-400">Showing all matched rows</span>
                </div>
                <div className="overflow-x-auto max-h-96">
                  <table className="w-full text-sm">
                    <thead className="sticky top-0 bg-gray-50 border-b border-gray-200">
                      <tr className="text-left text-gray-500 text-xs">
                        <th className="px-4 py-2.5 font-medium">Date</th>
                        <th className="px-4 py-2.5 font-medium">Script</th>
                        <th className="px-4 py-2.5 font-medium">Type</th>
                        <th className="px-4 py-2.5 font-medium text-right">Qty</th>
                        <th className="px-4 py-2.5 font-medium text-right">Buy</th>
                        <th className="px-4 py-2.5 font-medium text-right">Sell</th>
                        <th className="px-4 py-2.5 font-medium text-right">Points</th>
                        <th className="px-4 py-2.5 font-medium text-right">P&L</th>
                        <th className="px-4 py-2.5 font-medium">Notes</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((r, i) => {
                        const pts = r.sell - r.buy
                        const pnl = pts * r.qty
                        return (
                          <tr key={i} className="border-t border-gray-100 hover:bg-gray-50">
                            <td className="px-4 py-2 text-gray-600 whitespace-nowrap">{r.closeDate}</td>
                            <td className="px-4 py-2 font-medium">{r.script}</td>
                            <td className="px-4 py-2">
                              <span className={`text-xs font-semibold px-1.5 py-0.5 rounded ${
                                r.option === 'CE' ? 'bg-blue-50 text-blue-700' :
                                r.option === 'PE' ? 'bg-amber-50 text-amber-700' :
                                'bg-purple-50 text-purple-700'
                              }`}>{r.option}</span>
                            </td>
                            <td className="px-4 py-2 text-right text-gray-600">{r.qty}</td>
                            <td className="px-4 py-2 text-right text-gray-600">{r.buy.toFixed(2)}</td>
                            <td className="px-4 py-2 text-right text-gray-600">{r.sell.toFixed(2)}</td>
                            <td className={`px-4 py-2 text-right font-medium ${pts >= 0 ? 'text-emerald-600' : 'text-red-500'}`}>
                              {pts >= 0 ? '+' : ''}{pts.toFixed(2)}
                            </td>
                            <td className={`px-4 py-2 text-right font-medium ${pnl >= 0 ? 'text-emerald-600' : 'text-red-500'}`}>
                              {fmt.inr(pnl)}
                            </td>
                            <td className="px-4 py-2 text-gray-400 text-xs max-w-[140px] truncate">{r.notes}</td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Action row */}
              <div className="flex gap-3 items-center">
                <button
                  onClick={handleConfirm}
                  className="px-5 py-2 bg-indigo-600 text-white rounded-md text-sm font-medium hover:bg-indigo-700"
                >
                  {mode === 'replace' ? `Replace all trades with ${rows.length} imported` : `Append ${rows.length} trades`}
                </button>
                <button
                  onClick={handleReset}
                  className="px-4 py-2 bg-gray-100 text-gray-700 rounded-md text-sm font-medium hover:bg-gray-200"
                >
                  Cancel
                </button>
                <p className="text-xs text-gray-400 ml-2">
                  {mode === 'replace' ? '⚠️ This will overwrite your current trade list.' : 'Existing trades are kept.'}
                </p>
              </div>
            </div>
          )}
        </>
      )}

      {/* Help */}
      {stage === 'idle' && (
        <div className="bg-gray-50 border border-gray-200 rounded-xl p-5 space-y-2">
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">How it works</p>
          <ol className="text-sm text-gray-600 space-y-1.5 list-decimal list-inside">
            <li>Download your <strong>F&O tradebook</strong> from Zerodha Console → Reports → Tradebook</li>
            <li>Drop the <code className="bg-gray-100 px-1 rounded text-xs">.xlsx</code> file above</li>
            <li>The engine FIFO-matches all buy/sell executions per contract</li>
            <li>Review the preview and confirm to load into your journal</li>
          </ol>
          <p className="text-xs text-gray-400 mt-2">
            Supports CE, PE, and FUT contracts. Handles long and short positions. Weighted-average price for partial fills.
          </p>
          <datalist id="script-list">
            {SUGGESTION_SCRIPTS.map(s => <option key={s} value={s} />)}
          </datalist>
        </div>
      )}
    </div>
  )
}
