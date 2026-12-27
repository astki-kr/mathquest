interface Props {
  value: string
  onChange: (v: string) => void
  onSubmit: () => void
  /** Text answers need a letter row too (e.g. "7 r 2", "3/4"). */
  extraKeys?: string[]
  disabled?: boolean
}

const DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9']

export function Keypad({ value, onChange, onSubmit, extraKeys = [], disabled }: Props) {
  const press = (k: string) => onChange(value + k)
  // A single extra key (numeric answers just need ".") folds into the
  // bottom utility row instead of getting its own row — on a small phone
  // that whole extra row was the single biggest avoidable cost in this
  // component, for a key most answers never need. Multiple extra keys (text
  // answers: "/", "r", ".", " ") still get their own row — folding four of
  // them in would make the bottom row seven keys wide.
  const folded = extraKeys.length === 1 ? extraKeys[0] : null
  const ownRow = folded === null ? extraKeys : []

  return (
    <div className="no-select">
      {ownRow.length > 0 && (
        <div className="grid grid-cols-4 gap-1.5 mb-1.5">
          {ownRow.map((k) => (
            <Key key={k} onPress={() => press(k)} disabled={disabled} muted>
              {k}
            </Key>
          ))}
        </div>
      )}
      <div className="grid grid-cols-3 gap-1.5">
        {DIGITS.map((d) => (
          <Key key={d} onPress={() => press(d)} disabled={disabled}>
            {d}
          </Key>
        ))}
      </div>
      <div className={`grid gap-1.5 mt-1.5 ${folded ? 'grid-cols-4' : 'grid-cols-3'}`}>
        <Key onPress={() => press('-')} disabled={disabled} muted>
          −
        </Key>
        <Key onPress={() => press('0')} disabled={disabled}>
          0
        </Key>
        <Key onPress={() => onChange(value.slice(0, -1))} disabled={disabled} muted>
          ⌫
        </Key>
        {folded && (
          <Key onPress={() => press(folded)} disabled={disabled} muted>
            {folded}
          </Key>
        )}
      </div>
      <button
        className="btn-primary w-full mt-3"
        onClick={onSubmit}
        disabled={disabled || value.trim().length === 0}
      >
        Check
      </button>
    </div>
  )
}

function Key({
  children,
  onPress,
  disabled,
  muted,
}: {
  children: React.ReactNode
  onPress: () => void
  disabled?: boolean
  muted?: boolean
}) {
  return (
    <button
      className={`btn min-h-[52px] text-xl font-semibold border border-edge ${
        muted ? 'bg-surface text-muted' : 'bg-card text-slate-100'
      }`}
      onClick={onPress}
      disabled={disabled}
      type="button"
    >
      {children}
    </button>
  )
}
