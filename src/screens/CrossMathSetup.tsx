import { useStore } from '../store/useStore'
import { LEVEL_FOR_DIFFICULTY } from '../skills/crossmathGrid'

const DIFFICULTY_BLURB: Record<'easy' | 'medium' | 'hard', { label: string; blurb: string }> = {
  easy: { label: 'Easy', blurb: 'A 5×5 grid, addition only.' },
  medium: { label: 'Medium', blurb: 'A 7×7 grid, up to all four operations.' },
  hard: { label: 'Hard', blurb: 'The full 9×9 crossword of equations.' },
}

/**
 * Free-play difficulty choice: pick a size and solve, no level or
 * progression attached — the same "just let me pick" shape as KenKen's
 * setup screen. The adaptive ladder still exists for CrossMath in Topic
 * Practice.
 */
export function CrossMathSetup() {
  const { go, startSession } = useStore()

  return (
    <div className="max-w-2xl mx-auto px-5 py-6 space-y-5">
      <button className="text-muted text-sm py-2" onClick={() => go('puzzle-setup')}>
        ← Back
      </button>
      <h1 className="text-2xl font-bold">CrossMath</h1>
      <p className="text-muted">Choose a difficulty. Each puzzle is a fresh one — solve as many as you like.</p>

      <div className="space-y-3">
        {(Object.keys(DIFFICULTY_BLURB) as (keyof typeof DIFFICULTY_BLURB)[]).map((diff) => (
          <button
            key={diff}
            className="card p-5 w-full flex items-center justify-between text-left active:scale-[0.98] transition"
            onClick={() => startSession('topic', 0, 'crossmath', LEVEL_FOR_DIFFICULTY[diff])}
          >
            <div>
              <div className="text-xl font-bold">{DIFFICULTY_BLURB[diff].label}</div>
              <div className="text-sm text-muted">{DIFFICULTY_BLURB[diff].blurb}</div>
            </div>
            <span className="text-3xl text-accent2">→</span>
          </button>
        ))}
      </div>
    </div>
  )
}
