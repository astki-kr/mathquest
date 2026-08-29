/**
 * fastThresholdMs by level: 8s at level 1 scaling to 25s at level 10.
 * Used only for promotion — a slow correct answer is never punished.
 */
export function fastThreshold(level: number, multiplier = 1): number {
  const clamped = Math.max(1, Math.min(10, level))
  return Math.round((8000 + ((clamped - 1) * 17000) / 9) * multiplier)
}

export function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n))
}

export function median(values: number[]): number {
  if (values.length === 0) return 0
  const s = values.slice().sort((a, b) => a - b)
  const mid = Math.floor(s.length / 2)
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2
}

/** Local calendar date as YYYY-MM-DD. Streaks are a local-time concept. */
export function isoDate(t: number = Date.now()): string {
  const d = new Date(t)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

export function daysBetween(a: string, b: string): number {
  const [ay, am, ad] = a.split('-').map(Number)
  const [by, bm, bd] = b.split('-').map(Number)
  const ms = Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)
  return Math.round(ms / 86400000)
}

export const DAY = 86400000

/** Answers are compared loosely: whitespace, case and unicode signs normalised. */
export function normalise(v: string | number): string {
  return String(v)
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/[×x*]/g, '*')
    .replace(/[÷/]/g, '/')
    .replace(/,/g, '.')
}

export function answersMatch(given: string | number, expected: string | number): boolean {
  const g = normalise(given)
  const e = normalise(expected)
  if (g === e) return true
  const gn = Number(g)
  const en = Number(e)
  if (!Number.isNaN(gn) && !Number.isNaN(en)) return Math.abs(gn - en) < 1e-9
  return false
}
