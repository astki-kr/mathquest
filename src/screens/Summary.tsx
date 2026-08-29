import { getSkill } from '../skills'
import { useStore } from '../store/useStore'
import { VOCAB_BY_DE } from '../i18n/vocab'

export function Summary() {
  const { summary, save, go, streakCounted, freshMilestones } = useStore()
  if (!summary) return null

  return (
    <div className="max-w-2xl mx-auto px-5 py-8 space-y-5">
      <h1 className="text-3xl font-bold">
        {summary.correct} right today.
      </h1>
      <p className="text-lg text-accent">{summary.line}</p>

      <div className="grid grid-cols-2 gap-3">
        <Stat label="XP earned" value={`+${summary.xp}`} />
        <Stat label="Total XP" value={save.xp.toLocaleString()} />
      </div>

      {summary.levelUps.length > 0 && (
        <section className="card p-4 space-y-2">
          <h2 className="text-sm uppercase tracking-wide text-muted">Levelled up</h2>
          {summary.levelUps.map((l) => (
            <div key={l.skillId} className="flex justify-between">
              <span>{getSkill(l.skillId).name_en}</span>
              <span className="text-accent2 font-semibold">Level {l.to}</span>
            </div>
          ))}
        </section>
      )}

      {summary.newVocab.length > 0 && (
        <section className="card p-4 space-y-2">
          <h2 className="text-sm uppercase tracking-wide text-muted">New German words</h2>
          {summary.newVocab.map((t) => (
            <div key={t} className="flex justify-between">
              <span>{t}</span>
              <span className="text-muted">{VOCAB_BY_DE[t]?.en}</span>
            </div>
          ))}
        </section>
      )}

      {freshMilestones.length > 0 && (
        <section className="grid grid-cols-2 gap-3">
          {freshMilestones.map((m) => (
            <div key={m.id} className="card p-4 text-center animate-pop bg-accent2/10 border-accent2/40">
              <div className="text-3xl">{m.icon}</div>
              <div className="font-semibold mt-1">{m.title}</div>
              <div className="text-xs text-muted">{m.detail}</div>
            </div>
          ))}
        </section>
      )}

      {summary.mode === 'daily' && (
        <section className="card p-4">
          {streakCounted ? (
            <div>
              <span className="text-2xl">🔥</span>{' '}
              <span className="font-semibold">{save.streak.current} day streak.</span>
              {save.streak.current === save.streak.longest && save.streak.current > 1 && (
                <span className="text-muted"> That's your longest yet.</span>
              )}
            </div>
          ) : (
            <div className="text-muted">Extra practice — today's streak was already in the bag.</div>
          )}
        </section>
      )}

      <button className="btn-primary w-full" onClick={() => go('home')}>
        Done
      </button>
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="card p-4">
      <div className="text-2xl font-bold">{value}</div>
      <div className="text-xs text-muted uppercase tracking-wide">{label}</div>
    </div>
  )
}
