/** Fixed display rate: wallet/upstream pricing stays in USD, UI shows Rupiah. */
export const USD_TO_IDR = 19_000

const idrFormatter = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 })

export function usdToIdr(usd: number): number {
  return Math.round((Number(usd) || 0) * USD_TO_IDR)
}

export function formatIdr(usd: number): string {
  return `Rp${idrFormatter.format(usdToIdr(usd))}`
}

/** Compact label for narrow badges: Rp4,8rb / Rp285rb / Rp1,9jt. */
export function formatIdrCompact(usd: number): string {
  const value = usdToIdr(usd)
  if (value < 1000) return `Rp${value}`
  const trim = (n: number) => String(Math.round(n * 10) / 10).replace('.', ',')
  if (value >= 1_000_000) return `Rp${trim(value / 1_000_000)}jt`
  return `Rp${trim(value / 1000)}rb`
}
