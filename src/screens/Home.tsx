import { useStore } from '../store/useStore'
import { nextRank, rankFor } from '../lib/milestones'
import { isoDate } from '../lib/util'

export function Home() {
  const { save, go, startSession } = useStore()
  const rank = rankFor(save.xp)
  const next = nextRank(save.xp)
  const doneToday = save.streak.lastCompleted === isoDate()

  return (
    <div className="max-w-2xl mx-auto px-5 py-6 space-y-5">
      <header className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">MathQuest</h1>
          <p className="text-muted text-sm mt-1">
            {rank} · {save.xp.toLocaleString()} XP
            {next && <span className="text-slate-500"> · {next.at - save.xp} to {next.label}</span>}
          </p>
        </div>
        <button className="text-xs text-slate-500 underline underline-offset-4 py-2" onClick={() => go('parent')}>
          Parent view
        </button>
      </header>

      {/*
        Deliberately compact: a single row, no grid, no 30-day heatmap here.
        The detailed activity history still lives in Parent view — this
        screen's job is "how am I doing right now," not a chart, and it
        should never push the four session buttons below the fold.
      */}
      <section className="card px-4 py-3 flex items-center gap-5">
        <div className="flex items-baseline gap-1.5">
          <span className="text-2xl font-bold text-accent">{save.streak.current}</span>
          <span className="text-xs text-muted uppercase tracking-wide">day streak</span>
        </div>
        <div className="flex items-baseline gap-1.5">
          <span className="text-lg font-semibold">{save.streak.longest}</span>
          <span className="text-xs text-muted uppercase tracking-wide">longest</span>
        </div>
        {save.streak.freezes > 0 && (
          <span className="ml-auto text-lg" title={`${save.streak.freezes} streak freeze${save.streak.freezes === 1 ? '' : 's'}`}>
            {'❄️'.repeat(save.streak.freezes)}
          </span>
        )}
      </section>

      <div className="space-y-3">
        <button className="btn-primary w-full flex items-center justify-between" onClick={() => go('daily-setup')}>
          <span>Daily Challenge</span>
          <span className="text-sm font-medium opacity-70">
            {doneToday ? 'done today · practice' : '3 or 5 questions'}
          </span>
        </button>
        <button className="btn-ghost w-full flex items-center justify-between" onClick={() => startSession('quick', 12)}>
          <span>Quick Session</span>
          <span className="text-sm font-medium text-muted">12 questions</span>
        </button>
        <button className="btn-ghost w-full flex items-center justify-between" onClick={() => go('skills')}>
          <span>Topic Practice</span>
          <span className="text-sm font-medium text-muted">pick a skill</span>
        </button>
        <button
          className="btn-ghost w-full flex items-center justify-between"
          onClick={() => go('puzzle-setup')}
        >
          <span>Puzzle Mode</span>
          <span className="text-sm font-medium text-muted">series, logic or KenKen</span>
        </button>
      </div>

      <button className="w-full text-center text-sm text-muted py-3" onClick={() => go('vocab')}>
        Wörterbuch · {Object.keys(save.vocab).length} words
      </button>
    </div>
  )
}
