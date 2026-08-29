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

  return (
    <div className="no-select">
      {extraKeys.length > 0 && (
        <div className="grid grid-cols-4 gap-2 mb-2">
          {extraKeys.map((k) => (
            <Key key={k} onPress={() => press(k)} disabled={disabled} muted>
              {k}
            </Key>
          ))}
        </div>
      )}
      <div className="grid grid-cols-3 gap-2">
        {DIGITS.map((d) => (
          <Key key={d} onPress={() => press(d)} disabled={disabled}>
            {d}
          </Key>
        ))}
        <Key onPress={() => press('-')} disabled={disabled} muted>
          −
        </Key>
        <Key onPress={() => press('0')} disabled={disabled}>
          0
        </Key>
        <Key onPress={() => onChange(value.slice(0, -1))} disabled={disabled} muted>
          ⌫
        </Key>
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
      className={`btn min-h-[62px] text-2xl font-semibold border border-edge ${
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
