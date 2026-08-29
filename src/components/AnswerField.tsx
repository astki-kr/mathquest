interface Props {
  value: string
  placeholder?: string
  /** Dimmed once the answer is in and the question is being explained. */
  settled?: boolean
}

/**
 * What he has typed so far. The keypad has no display of its own, so without
 * this there is no way to check an answer before committing to it — which is
 * exactly when a child most wants to look.
 */
export function AnswerField({ value, placeholder = 'Your answer', settled }: Props) {
  return (
    <div
      aria-live="polite"
      aria-label="Your answer"
      className={`card px-5 py-4 flex items-center justify-center min-h-[72px] transition ${
        value ? 'border-accent2/50' : ''
      } ${settled ? 'opacity-60' : ''}`}
    >
      {value ? (
        <span className="text-4xl font-semibold tabular-nums tracking-wide break-all text-center">
          {value}
        </span>
      ) : (
        <span className="text-2xl text-slate-500">{placeholder}</span>
      )}
      {!settled && <span className="caret ml-1" aria-hidden="true" />}
    </div>
  )
}
