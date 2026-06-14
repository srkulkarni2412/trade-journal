// FIFO matching engine — ported from zerodha_to_journal.py
import type { Trade } from './types'

// ── Symbol parsing ────────────────────────────────────────────────────────────

const WEEKLY_OPT_RE  = /^(.+?)(\d{2})([1-9OND])(\d{2})(\d+(?:\.\d+)?)(CE|PE)$/
const MONTHLY_OPT_RE = /^(.+?)(\d{2}[A-Z]{3})(\d+(?:\.\d+)?)(CE|PE)$/
const FUT_RE         = /^(.+?)(\d{2}[A-Z]{3})FUT$/

const MONTH_CODE: Record<string, string> = {
  '1':'JAN','2':'FEB','3':'MAR','4':'APR','5':'MAY','6':'JUN',
  '7':'JUL','8':'AUG','9':'SEP','O':'OCT','N':'NOV','D':'DEC',
}

interface ParsedSymbol {
  underlying: string
  instrument: 'CE' | 'PE' | 'FUT'
  strike: string | null
  expiry: string
}

function parseSymbol(sym: string): ParsedSymbol {
  let m = WEEKLY_OPT_RE.exec(sym)
  if (m) {
    const [, underlying, yy, mcode, dd, strike, opt] = m
    return { underlying, instrument: opt as 'CE' | 'PE', strike, expiry: `${dd}${MONTH_CODE[mcode] ?? mcode}${yy}` }
  }
  m = MONTHLY_OPT_RE.exec(sym)
  if (m) return { underlying: m[1], instrument: m[4] as 'CE' | 'PE', strike: m[3], expiry: m[2] }
  m = FUT_RE.exec(sym)
  if (m) return { underlying: m[1], instrument: 'FUT', strike: null, expiry: m[2] }
  return { underlying: sym, instrument: 'CE', strike: null, expiry: '' }
}

// ── Raw execution (from tradebook parser) ─────────────────────────────────────

export interface Execution {
  symbol: string
  date: string       // ISO yyyy-MM-dd
  type: 'buy' | 'sell'
  qty: number
  price: number
  oet: string        // ISO datetime string — used for ordering within a day
  tid: string
}

// ── Internal queue entry ──────────────────────────────────────────────────────

interface QueueEntry { date: string; price: number; qty: number }

interface RawPair {
  symbol: string
  buyDate: string
  sellDate: string
  qty: number
  buy: number
  sell: number
}

// ── FIFO match ────────────────────────────────────────────────────────────────

export function fifoMatch(execs: Execution[]): RawPair[] {
  const bySymbol: Record<string, Execution[]> = {}
  for (const e of execs) {
    ;(bySymbol[e.symbol] ??= []).push(e)
  }

  const pairs: RawPair[] = []

  for (const [sym, lst] of Object.entries(bySymbol)) {
    lst.sort((a, b) => a.oet.localeCompare(b.oet) || a.tid.localeCompare(b.tid))
    const longs:  QueueEntry[] = []
    const shorts: QueueEntry[] = []

    for (const e of lst) {
      let qty = e.qty

      if (e.type === 'buy') {
        // Close any open shorts first (buy-to-cover)
        while (qty > 0 && shorts.length > 0) {
          const s = shorts[0]
          const m = Math.min(qty, s.qty)
          pairs.push({ symbol: sym, buyDate: e.date, sellDate: s.date, qty: m, buy: e.price, sell: s.price })
          s.qty -= m
          qty   -= m
          if (s.qty === 0) shorts.shift()
        }
        if (qty > 0) longs.push({ date: e.date, price: e.price, qty })

      } else {
        // Close any open longs first (FIFO)
        while (qty > 0 && longs.length > 0) {
          const b = longs[0]
          const m = Math.min(qty, b.qty)
          pairs.push({ symbol: sym, buyDate: b.date, sellDate: e.date, qty: m, buy: b.price, sell: e.price })
          b.qty -= m
          qty   -= m
          if (b.qty === 0) longs.shift()
        }
        if (qty > 0) shorts.push({ date: e.date, price: e.price, qty })
      }
    }
  }

  return pairs
}

// ── Aggregate & convert to Trade rows ─────────────────────────────────────────

export type TradeImportRow = Omit<Trade, 'id'> & { closeDate: string }

export function aggregatePairs(pairs: RawPair[], startDate?: string): TradeImportRow[] {
  const buckets: Record<string, {
    qty: number; buyXqty: number; sellXqty: number; parsed: ParsedSymbol
  }> = {}

  for (const p of pairs) {
    const k = `${p.symbol}\x00${p.buyDate}\x00${p.sellDate}`
    if (!buckets[k]) buckets[k] = { qty: 0, buyXqty: 0, sellXqty: 0, parsed: parseSymbol(p.symbol) }
    buckets[k].qty      += p.qty
    buckets[k].buyXqty  += p.buy  * p.qty
    buckets[k].sellXqty += p.sell * p.qty
  }

  const rows: TradeImportRow[] = []

  for (const [k, b] of Object.entries(buckets)) {
    const [, buyDate, sellDate] = k.split('\x00')
    const isShort  = buyDate > sellDate
    const closeDate = isShort ? buyDate : sellDate
    if (startDate && closeDate < startDate) continue

    const qty      = b.qty
    const buyAvg   = parseFloat((b.buyXqty  / qty).toFixed(4))
    const sellAvg  = parseFloat((b.sellXqty / qty).toFixed(4))
    const { underlying, instrument, strike, expiry } = b.parsed
    const notes = strike ? `${expiry} ${strike}` : expiry

    rows.push({
      buyDate: closeDate,
      sellDate: closeDate,
      closeDate,
      option: instrument,
      script: underlying,
      qty,
      buy: buyAvg,
      sell: sellAvg,
      notes,
    })
  }

  rows.sort((a, b) => a.closeDate.localeCompare(b.closeDate) || a.script.localeCompare(b.script))
  return rows
}
