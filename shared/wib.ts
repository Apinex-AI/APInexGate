export const WIB_OFFSET_MS = 7 * 60 * 60 * 1000

/** ISO timestamp for 00:00 Asia/Jakarta on the calendar day containing `now`. */
export function startOfWibDayIso(now: Date = new Date()) {
  const shifted = new Date(now.getTime() + WIB_OFFSET_MS)
  const midnightUtc = Date.UTC(
    shifted.getUTCFullYear(),
    shifted.getUTCMonth(),
    shifted.getUTCDate(),
  )
  return new Date(midnightUtc - WIB_OFFSET_MS).toISOString()
}
