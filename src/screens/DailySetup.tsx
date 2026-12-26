import { useStore } from '../store/useStore'
import { isoDate } from '../lib/util'

export function DailySetup() {
  const { go, startSession, save } = useStore()
  const alreadyToday = save.streak.lastCompleted === isoDate()

  return (
    <div className="max-w-2xl mx-auto px-5 py-6 space-y-5">
      <button className="text-muted text-sm py-2" onClick={() => go('home')}>
        ← Back
      </button>
      <h1 className="text-2xl font-bold">Daily Challenge</h1>
      <p className="text-muted">
        {alreadyToday
          ? "You've already done today's challenge — this one is extra practice."
          : 'Finish it and your streak goes up. However it goes.'}
      </p>

      <div className="grid grid-cols-2 gap-4">
        {[3, 5].map((n) => (
          <button
            key={n}
            className="card p-8 flex flex-col items-center gap-2 active:scale-[0.98] transition"
            onClick={() => startSession('daily', n)}
          >
            <span className="text-5xl font-bold text-accent">{n}</span>
            <span className="text-muted">questions</span>
          </button>
        ))}
      </div>

      <button
        className="card p-5 w-full flex items-center gap-4 text-left active:scale-[0.99] transition"
        onClick={() => startSession('daily', 1, 'kenken')}
      >
        <span className="text-4xl">🧩</span>
        <div>
          <div className="font-semibold">KenKen Puzzle</div>
          <div className="text-sm text-muted">
            One grid a day — level {save.skills.kenken?.level ?? 1} today. It gets tougher as you keep solving it.
          </div>
        </div>
      </button>
    </div>
  )
}
