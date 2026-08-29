import { useRef, useState } from 'react'

/**
 * Chart tokens. These marks are drawn on the card surface (#1a2743) and were
 * validated against it for lightness band, chroma, CVD separation and contrast
 * — do not substitute the UI accent colours here, they sit outside the dark
 * lightness band and fail the check.
 */
export const VIZ = {
  primary: '#3987e5',
  secondary: '#d95926',
  tertiary: '#199e70',
  warning: '#fab219',
  grid: '#2a3a5c',
  axis: '#475b81',
  ink: '#e2e8f0',
  muted: '#8fa3c7',
  surface: '#1a2743',
  /** Single-hue sequential ramp, low → high, stepped for the dark surface. */
  ramp: ['#1f3560', '#184f95', '#256abf', '#3987e5', '#6da7ec'],
}

export interface Point {
  label: string
  value: number | null
}

interface LineProps {
  data: Point[]
  height?: number
  domain?: [number, number]
  format?: (v: number) => string
  /** A recessive band behind the line, e.g. the target accuracy range. */
  band?: { from: number; to: number; label: string }
  /** A single reference line, e.g. "above this the app has gone too easy". */
  refLine?: { at: number; label: string; color?: string }
  color?: string
}

/** Single-series line. No legend — the chart title names the series. */
export function LineChart({
  data,
  height = 150,
  domain,
  format = (v) => String(v),
  band,
  refLine,
  color = VIZ.primary,
}: LineProps) {
  const ref = useRef<HTMLDivElement>(null)
  const [hover, setHover] = useState<number | null>(null)
  const W = 600
  const H = height
  const PAD = { l: 34, r: 10, t: 10, b: 18 }

  const values = data.map((d) => d.value).filter((v): v is number => v !== null)
  if (values.length < 2) {
    return <Empty height={height} />
  }
  const [lo, hi] = domain ?? [Math.min(...values), Math.max(...values)]
  const span = hi - lo || 1

  const x = (i: number) => PAD.l + (i / Math.max(1, data.length - 1)) * (W - PAD.l - PAD.r)
  const y = (v: number) => PAD.t + (1 - (v - lo) / span) * (H - PAD.t - PAD.b)

  // Break the path wherever the series has no data, rather than interpolating.
  const segments: string[] = []
  let current: string[] = []
  data.forEach((d, i) => {
    if (d.value === null) {
      if (current.length > 1) segments.push(current.join(' '))
      current = []
      return
    }
    current.push(`${current.length ? 'L' : 'M'}${x(i).toFixed(1)},${y(d.value).toFixed(1)}`)
  })
  if (current.length > 1) segments.push(current.join(' '))

  const ticks = [lo, lo + span / 2, hi]
  const hovered = hover !== null ? data[hover] : null

  return (
    <div className="relative" ref={ref}>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full"
        style={{ height }}
        onMouseLeave={() => setHover(null)}
        onMouseMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect()
          const px = ((e.clientX - rect.left) / rect.width) * W
          const i = Math.round(((px - PAD.l) / (W - PAD.l - PAD.r)) * (data.length - 1))
          setHover(Math.max(0, Math.min(data.length - 1, i)))
        }}
      >
        {band && (
          <>
            <rect
              x={PAD.l}
              y={y(band.to)}
              width={W - PAD.l - PAD.r}
              height={Math.max(1, y(band.from) - y(band.to))}
              fill={VIZ.primary}
              opacity={0.09}
            />
            <text x={W - PAD.r} y={y(band.to) - 3} textAnchor="end" fontSize="9" fill={VIZ.muted}>
              {band.label}
            </text>
          </>
        )}

        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} stroke={VIZ.grid} strokeWidth={1} />
            <text x={PAD.l - 6} y={y(t)} textAnchor="end" dominantBaseline="central" fontSize="10" fill={VIZ.muted}>
              {format(t)}
            </text>
          </g>
        ))}

        {refLine && (
          <>
            <line
              x1={PAD.l}
              x2={W - PAD.r}
              y1={y(refLine.at)}
              y2={y(refLine.at)}
              stroke={refLine.color ?? VIZ.warning}
              strokeWidth={1.5}
              strokeDasharray="4 4"
            />
            <text x={PAD.l + 4} y={y(refLine.at) - 4} fontSize="9" fill={refLine.color ?? VIZ.warning}>
              {refLine.label}
            </text>
          </>
        )}

        {segments.map((d, i) => (
          <path key={i} d={d} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        ))}

        {hovered?.value != null && hover !== null && (
          <>
            <line x1={x(hover)} x2={x(hover)} y1={PAD.t} y2={H - PAD.b} stroke={VIZ.axis} strokeWidth={1} />
            {/* 2px surface ring keeps the marker readable over the line. */}
            <circle cx={x(hover)} cy={y(hovered.value)} r={5} fill={color} stroke={VIZ.surface} strokeWidth={2} />
          </>
        )}

        <text x={PAD.l} y={H - 4} fontSize="9" fill={VIZ.muted}>
          {data[0].label}
        </text>
        <text x={W - PAD.r} y={H - 4} textAnchor="end" fontSize="9" fill={VIZ.muted}>
          {data[data.length - 1].label}
        </text>
      </svg>

      {hovered && (
        <div className="absolute top-0 right-0 bg-ink border border-edge rounded-lg px-2 py-1 text-xs pointer-events-none">
          <span className="text-muted">{hovered.label}</span>{' '}
          <span className="font-semibold">{hovered.value === null ? '—' : format(hovered.value)}</span>
        </div>
      )}
    </div>
  )
}

/** One facet of a small-multiples grid: a single skill's level over time. */
export function Sparkline({ values, height = 34 }: { values: number[]; height?: number }) {
  if (values.length < 2) return <div style={{ height }} />
  const W = 100
  const H = height
  const lo = 1
  const hi = 10
  const x = (i: number) => (i / (values.length - 1)) * W
  const y = (v: number) => H - 2 - ((v - lo) / (hi - lo)) * (H - 4)
  const d = values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ')
  const last = values[values.length - 1]

  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="w-full" style={{ height }}>
      <path d={d} fill="none" stroke={VIZ.primary} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round"
        vectorEffect="non-scaling-stroke" />
      <circle cx={x(values.length - 1)} cy={y(last)} r={3} fill={VIZ.primary} stroke={VIZ.surface} strokeWidth={2} />
    </svg>
  )
}

export interface BarRow {
  label: string
  value: number | null
  display: string
}

/**
 * Horizontal bars, single series. Every bar is directly labelled, so the
 * numbers never depend on reading the axis.
 */
export function BarRows({ rows, max, color = VIZ.primary }: { rows: BarRow[]; max?: number; color?: string }) {
  const cap = max ?? Math.max(1, ...rows.map((r) => r.value ?? 0))
  return (
    <div className="space-y-1.5">
      {rows.map((r) => (
        <div key={r.label} className="flex items-center gap-3 group" title={`${r.label}: ${r.display}`}>
          <span className="text-xs text-muted w-32 shrink-0 truncate">{r.label}</span>
          <div className="flex-1 h-4 rounded bg-ink/60 relative overflow-hidden">
            {r.value !== null && (
              <div
                className="h-full transition-all"
                style={{
                  width: `${Math.max(2, (r.value / cap) * 100)}%`,
                  backgroundColor: color,
                  borderRadius: '0 4px 4px 0',
                }}
              />
            )}
          </div>
          <span className="text-xs tabular-nums w-14 text-right shrink-0">{r.display}</span>
        </div>
      ))}
    </div>
  )
}

/** Level distribution: how many skills sit at each level. */
export function LevelDistribution({ dist }: { dist: number[] }) {
  const max = Math.max(1, ...dist)
  return (
    <div className="flex items-end gap-1 h-16">
      {dist.map((n, i) => (
        <div key={i} className="flex-1 flex flex-col items-center gap-1" title={`Level ${i + 1}: ${n} skill${n === 1 ? '' : 's'}`}>
          <div
            className="w-full"
            style={{
              height: `${(n / max) * 100}%`,
              minHeight: n > 0 ? 4 : 0,
              backgroundColor: VIZ.primary,
              borderRadius: '4px 4px 0 0',
            }}
          />
          <span className="text-[9px] text-muted">{i + 1}</span>
        </div>
      ))}
    </div>
  )
}

function Empty({ height }: { height: number }) {
  return (
    <div className="flex items-center justify-center text-sm text-muted" style={{ height }}>
      Not enough data yet.
    </div>
  )
}
