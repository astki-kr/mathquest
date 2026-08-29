interface Props {
  level: number
  progress: number
  size?: number
  locked?: boolean
}

/** Level ring: the outer arc is progress within the level, the number is the level. */
export function SkillRing({ level, progress, size = 64, locked }: Props) {
  const stroke = 6
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const levelFrac = (level - 1) / 9

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="shrink-0">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#2a3a5c" strokeWidth={stroke} />
      {/* Levels reached so far. */}
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke={locked ? '#3c4a68' : '#38bdf8'}
        strokeWidth={stroke}
        strokeDasharray={`${c * levelFrac} ${c}`}
        strokeLinecap="round"
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
      />
      {/* Progress inside the current level, drawn just inside. */}
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r - stroke - 1}
        fill="none"
        stroke={locked ? '#334155' : '#4ade80'}
        strokeWidth={3}
        strokeDasharray={`${2 * Math.PI * (r - stroke - 1) * (progress / 100)} ${2 * Math.PI * (r - stroke - 1)}`}
        strokeLinecap="round"
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
      />
      <text
        x="50%"
        y="50%"
        dominantBaseline="central"
        textAnchor="middle"
        className="fill-slate-100 font-bold"
        fontSize={size * 0.34}
      >
        {locked ? '·' : level}
      </text>
    </svg>
  )
}
