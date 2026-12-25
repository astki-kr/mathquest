import { Heatmap } from '../components/Heatmap'
import { useStore } from '../store/useStore'
import { questionsPerDay } from '../lib/stats'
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

      <section className="card p-4">
        <div className="flex items-baseline gap-5">
          <div>
            <div className="text-4xl font-bold text-accent">{save.streak.current}</div>
            <div className="text-xs text-muted uppercase tracking-wide">day streak</div>
          </div>
          <div>
            <div className="text-xl font-semibold">{save.streak.longest}</div>
            <div className="text-xs text-muted uppercase tracking-wide">longest</div>
          </div>
          {save.streak.freezes > 0 && (
            <div className="ml-auto text-right">
              <div className="text-xl">{'❄️'.repeat(save.streak.freezes)}</div>
              <div className="text-xs text-muted">streak {save.streak.freezes === 1 ? 'freeze' : 'freezes'}</div>
            </div>
          )}
        </div>
        <div className="mt-4">
          <Heatmap counts={questionsPerDay(save)} days={30} />
        </div>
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
          onClick={() => startSession('puzzle', 10)}
        >
          <span>Puzzle Mode</span>
          <span className="text-sm font-medium text-muted">series, logic &amp; KenKen</span>
        </button>
      </div>

      <button className="w-full text-center text-sm text-muted py-3" onClick={() => go('vocab')}>
        Wörterbuch · {Object.keys(save.vocab).length} words
      </button>
    </div>
  )
}
