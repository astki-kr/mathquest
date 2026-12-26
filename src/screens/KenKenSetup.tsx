import { useStore } from '../store/useStore'
import { LEVEL_FOR_SIZE, sizesAvailable } from '../skills/kenkenGrid'

const SIZE_BLURB: Record<number, string> = {
  4: 'A gentle grid — four numbers, four rules to juggle.',
  5: 'A proper puzzle. Takes real thought.',
  6: 'The big one. Settle in.',
}

/**
 * Free-play size choice: pick exactly what grid to solve, no level or
 * progression attached. The adaptive ladder still exists for KenKen in Topic
 * Practice and the daily puzzle — this is the "just let me pick" option.
 */
export function KenKenSetup() {
  const { go, startSession } = useStore()
  const sizes = sizesAvailable()

  return (
    <div className="max-w-2xl mx-auto px-5 py-6 space-y-5">
      <button className="text-muted text-sm py-2" onClick={() => go('puzzle-setup')}>
        ← Back
      </button>
      <h1 className="text-2xl font-bold">KenKen Puzzle</h1>
      <p className="text-muted">Choose a size. Each grid is a fresh one — solve as many as you like.</p>

      <div className="space-y-3">
        {sizes.map((size) => (
          <button
            key={size}
            className="card p-5 w-full flex items-center justify-between text-left active:scale-[0.98] transition"
            onClick={() => startSession('topic', 0, 'kenken', LEVEL_FOR_SIZE[size])}
          >
            <div>
              <div className="text-xl font-bold">
                {size}×{size}
              </div>
              <div className="text-sm text-muted">{SIZE_BLURB[size]}</div>
            </div>
            <span className="text-3xl text-accent2">→</span>
          </button>
        ))}
      </div>
    </div>
  )
}
