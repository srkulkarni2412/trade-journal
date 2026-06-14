// Zerodha F&O tradebook xlsx parser — produces Execution[] for the FIFO engine
import * as XLSX from 'xlsx'
import type { Execution } from './fifo'

function toDateISO(v: unknown): string {
  if (v instanceof Date) return v.toISOString().slice(0, 10)
  if (typeof v === 'number') {
    // Excel serial date
    const d = new Date(Math.round((v - 25569) * 86400000))
    return d.toISOString().slice(0, 10)
  }
  const s = String(v ?? '').trim()
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10)
  const m = s.match(/^(\d{2})[/-](\d{2})[/-](\d{4})/)
  if (m) return `${m[3]}-${m[2]}-${m[1]}`
  return s
}

function toDateTimeISO(v: unknown): string {
  if (v instanceof Date) return v.toISOString()
  if (typeof v === 'number') return new Date(Math.round((v - 25569) * 86400000)).toISOString()
  return String(v ?? '').trim().replace('T', ' ')
}

export interface ParseResult {
  executions: Execution[]
  warnings: string[]
}

export function parseTradebook(file: File): Promise<ParseResult> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Failed to read file'))
    reader.onload = (e) => {
      try {
        const wb = XLSX.read(e.target!.result as ArrayBuffer, { type: 'array', cellDates: true })

        // Zerodha names the F&O sheet "F&O"
        const sheetName = wb.SheetNames.find(n => /f.{0,2}o/i.test(n)) ?? wb.SheetNames[0]
        const ws = wb.Sheets[sheetName]
        const rows: unknown[][] = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null })

        // Find header row containing "Symbol" and "Trade Type"
        let hdrIdx = -1
        for (let i = 0; i < Math.min(rows.length, 60); i++) {
          const r = rows[i] as unknown[]
          const strs = r.map(c => String(c ?? '').trim())
          if (strs.some(s => /^symbol$/i.test(s)) && strs.some(s => /trade.?type/i.test(s))) {
            hdrIdx = i; break
          }
        }
        if (hdrIdx < 0) { reject(new Error('"Symbol" + "Trade Type" header row not found. Is this a Zerodha F&O tradebook?')); return }

        const hdrs: Record<string, number> = {}
        ;(rows[hdrIdx] as unknown[]).forEach((h, i) => { if (h) hdrs[String(h).trim()] = i })

        const col = (name: string) => hdrs[name] ?? -1
        const iSym   = col('Symbol')
        const iDate  = col('Trade Date')
        const iType  = col('Trade Type')
        const iQty   = col('Quantity')
        const iPrice = col('Price')
        const iOET   = col('Order Execution Time')
        const iTID   = col('Trade ID')

        const warnings: string[] = []
        const executions: Execution[] = []
        const unknownSymbols = new Set<string>()

        for (let i = hdrIdx + 1; i < rows.length; i++) {
          const r = rows[i] as unknown[]
          const sym = r[iSym]
          if (!sym) continue
          const tt = String(r[iType] ?? '').trim().toLowerCase()
          if (tt !== 'buy' && tt !== 'sell') continue
          const qty   = Number(r[iQty])
          const price = Number(r[iPrice])
          if (!qty || !price || isNaN(qty) || isNaN(price)) continue

          const symStr = String(sym).trim()
          if (!/(?:CE|PE|FUT)$/i.test(symStr)) unknownSymbols.add(symStr)

          const date = toDateISO(r[iDate])
          const oet  = iOET >= 0 && r[iOET] ? toDateTimeISO(r[iOET]) : date + 'T00:00:00Z'
          const tid  = iTID >= 0 && r[iTID] ? String(r[iTID]) : String(i)

          executions.push({ symbol: symStr, date, type: tt as 'buy' | 'sell', qty, price, oet, tid })
        }

        if (unknownSymbols.size > 0) {
          warnings.push(`${unknownSymbols.size} symbol(s) not recognised as CE/PE/FUT — their P&L is excluded: ${[...unknownSymbols].slice(0, 5).join(', ')}${unknownSymbols.size > 5 ? '…' : ''}`)
        }

        resolve({ executions, warnings })
      } catch (err) {
        reject(err)
      }
    }
    reader.readAsArrayBuffer(file)
  })
}
