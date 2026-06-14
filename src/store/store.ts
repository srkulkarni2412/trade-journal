import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { AppState, Trade, Settings } from '../engine/types'

const DEFAULT_SETTINGS: Settings = {
  startDate: '2026-05-21',
  endDate: '2026-06-30',
  initialCapital: 300_000,
  dailyTargetPct: 0.05,
  lotSizes: { NIFTY: 75, BANKNIFTY: 30, FINNIFTY: 65 },
  defaultLotSize: 30,
  baseLots: 10,
  pointsPerTrade: 100,
  ratePerUnit: 1_000,
  sessionsPerBlock: 10,
  capitalBumpPct: 0.50,
  planningScript: 'NIFTY',
}

interface Store extends AppState {
  addTrade: (trade: Trade) => void
  updateTrade: (trade: Trade) => void
  deleteTrade: (id: string) => void
  setDayFlag: (date: string, rulesFollowed: boolean | null) => void
  setNetPL: (date: string, netPL: number | undefined) => void
  bulkImportTrades: (trades: Omit<Trade, 'id'>[], mode: 'replace' | 'append') => void
  updateSettings: (partial: Partial<Settings>) => void
  importState: (state: AppState) => void
  resetToDefaults: () => void
}

export const useStore = create<Store>()(
  persist(
    (set) => ({
      settings: DEFAULT_SETTINGS,
      trades: [],
      dayFlags: [],

      addTrade: (trade) =>
        set((s) => ({ trades: [...s.trades, trade] })),

      updateTrade: (trade) =>
        set((s) => ({ trades: s.trades.map((t) => (t.id === trade.id ? trade : t)) })),

      deleteTrade: (id) =>
        set((s) => ({ trades: s.trades.filter((t) => t.id !== id) })),

      setDayFlag: (date, rulesFollowed) =>
        set((s) => {
          const exists = s.dayFlags.some((f) => f.date === date)
          if (exists) {
            return { dayFlags: s.dayFlags.map((f) => (f.date === date ? { ...f, rulesFollowed } : f)) }
          }
          return { dayFlags: [...s.dayFlags, { date, rulesFollowed }] }
        }),

      setNetPL: (date, netPL) =>
        set((s) => {
          const exists = s.dayFlags.some((f) => f.date === date)
          if (exists) {
            return { dayFlags: s.dayFlags.map((f) => (f.date === date ? { ...f, netPL } : f)) }
          }
          return { dayFlags: [...s.dayFlags, { date, rulesFollowed: null, netPL }] }
        }),

      bulkImportTrades: (newTrades, mode) =>
        set((s) => {
          const withIds = newTrades.map((t) => ({ ...t, id: crypto.randomUUID() }))
          return { trades: mode === 'replace' ? withIds : [...s.trades, ...withIds] }
        }),

      updateSettings: (partial) =>
        set((s) => ({ settings: { ...s.settings, ...partial } })),

      importState: (state) => set(state),

      resetToDefaults: () =>
        set({ settings: DEFAULT_SETTINGS, trades: [], dayFlags: [] }),
    }),
    { name: 'trade-journal' },
  ),
)
