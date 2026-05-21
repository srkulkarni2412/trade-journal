const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 })
const inrDec = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 })
const pct = new Intl.NumberFormat('en-IN', { style: 'percent', maximumFractionDigits: 2 })
const num = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 })

export const fmt = {
  inr: (v: number) => inr.format(v),
  inrDec: (v: number) => inrDec.format(v),
  pct: (v: number) => pct.format(v),
  num: (v: number) => num.format(v),
  pts: (v: number) => `${v >= 0 ? '+' : ''}${num.format(v)} pts`,
}
