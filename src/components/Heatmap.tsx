import { DAY, isoDate } from '../lib/util'

interface Props {
  /** date -> number of questions that day */
  counts: Record<string, number>
  days?: number
}

/**
 * Activity heatmap. Empty days are quiet grey, never a scolding colour.
 *
 * `w-full` on the grid is load-bearing, not decorative: `gridAutoColumns:
 * minmax(0,1fr)` only resolves to real pixel widths once the grid container
 * itself has a definite width to divide — without it the implicit columns
 * collapse toward zero, which rendered as one stray square and nothing else.
 */
export function Heatmap({ counts, days = 30 }: Props) {
  const today = Date.now()
  const cells = Array.from({ length: days }, (_, i) => {
    const date = isoDate(today - (days - 1 - i) * DAY)
    return { date, n: counts[date] ?? 0 }
  })
  const max = Math.max(1, ...cells.map((c) => c.n))

  return (
    <div className="grid grid-flow-col grid-rows-5 gap-1 w-full" style={{ gridAutoColumns: 'minmax(0, 1fr)' }}>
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
