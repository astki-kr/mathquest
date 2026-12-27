import { DAY, isoDate } from '../lib/util'

interface Props {
  /** date -> number of questions that day */
  counts: Record<string, number>
  days?: number
}

/**
 * Activity heatmap. Empty days are quiet grey, never a scolding colour.
 *
 * Deliberately the plainest CSS grid pattern there is: a fixed number of
 * explicit, equal-width columns (`grid-template-columns: repeat(n, 1fr)`),
 * filled in normal row-major order. The previous version used
 * `grid-auto-flow: column` with implicit, `fr`-sized auto-columns — relying
 * on the browser to size tracks it generated on the fly rather than ones
 * named in the template, which is a rougher-supported corner of Grid and
 * rendered as a single stray cell with the rest collapsed to nothing.
 */
export function Heatmap({ counts, days = 30 }: Props) {
  const today = Date.now()
  const cells = Array.from({ length: days }, (_, i) => {
    const date = isoDate(today - (days - 1 - i) * DAY)
    return { date, n: counts[date] ?? 0 }
  })
  const max = Math.max(1, ...cells.map((c) => c.n))
  const columns = days <= 30 ? 10 : 15

  return (
    <div
      className="grid gap-1 w-full"
      style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
    >
      {cells.map((c) => {
        const t = c.n === 0 ? 0 : 0.25 + 0.75 * (c.n / max)
        return (
          <div
            key={c.date}
            title={`${c.date}: ${c.n} question${c.n === 1 ? '' : 's'}`}
            className="aspect-square rounded-[3px]"
            style={{
              backgroundColor: c.n === 0 ? '#1a2743' : `rgba(74, 222, 128, ${t})`,
            }}
          />
        )
      })}
    </div>
  )
}
