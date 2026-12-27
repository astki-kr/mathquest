import { useStore } from '../store/useStore'

/**
 * Puzzle Mode's front door: the interleaved series + deduction session, a
 * pure KenKen session (its own size-pick screen), or a pure CrossMath
 * session (its own difficulty-pick screen) — no longer one fixed
 * three-skill mix. Picking KenKen or CrossMath means just that puzzle.
 */
export function PuzzleSetup() {
  const { go, startSession } = useStore()

  return (
    <div className="max-w-2xl mx-auto px-5 py-6 space-y-5">
      <button className="text-muted text-sm py-2" onClick={() => go('home')}>
        ← Back
      </button>
      <h1 className="text-2xl font-bold">Puzzle Mode</h1>

      <div className="space-y-3">
        <button
          className="card p-5 w-full flex items-center gap-4 text-left active:scale-[0.98] transition"
          onClick={() => startSession('puzzle', 10)}
        >
          <span className="text-4xl">🔢</span>
          <div>
            <div className="font-semibold">Series & Logic</div>
            <div className="text-sm text-muted">Number patterns and logic puzzles, mixed together</div>
          </div>
        </button>

        <button
          className="card p-5 w-full flex items-center gap-4 text-left active:scale-[0.98] transition"
          onClick={() => go('kenken-setup')}
        >
          <span className="text-4xl">🧩</span>
          <div>
            <div className="font-semibold">KenKen</div>
            <div className="text-sm text-muted">Pick a grid size and solve</div>
          </div>
        </button>

        <button
          className="card p-5 w-full flex items-center gap-4 text-left active:scale-[0.98] transition"
          onClick={() => go('crossmath-setup')}
        >
          <span className="text-4xl">➕</span>
          <div>
            <div className="font-semibold">CrossMath</div>
            <div className="text-sm text-muted">A crossword of equations — pick a difficulty and solve</div>
          </div>
        </button>
      </div>
    </div>
  )
}
