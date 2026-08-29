interface Props {
  choices: string[]
  onPick: (choice: string) => void
  disabled?: boolean
  /** Choices already tried and not right — dimmed, never marked wrong. */
  tried?: string[]
}

export function ChoiceGrid({ choices, onPick, disabled, tried = [] }: Props) {
  // Two options side by side (no-fail mode), more than two stack in a grid.
  const cols = choices.length === 2 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1 sm:grid-cols-2'
  return (
    <div className={`grid ${cols} gap-3 no-select`}>
      {choices.map((c) => {
        const used = tried.includes(c)
        return (
          <button
            key={c}
            className={`btn-ghost text-left ${used ? 'opacity-40' : ''}`}
            onClick={() => onPick(c)}
            disabled={disabled || used}
            type="button"
          >
            {c}
          </button>
        )
      })}
    </div>
  )
}
