import { useEffect, useRef, useState } from 'react'
import type { SaveState } from '../types'
import { BarRows, LevelDistribution, LineChart, Sparkline, VIZ } from '../components/Charts'
import { Heatmap } from '../components/Heatmap'
import { MILESTONES } from '../lib/milestones'
import {
  type StorageHealth,
  importInto,
  isBackupDue,
  readBackupFile,
  recordBackup,
  shareOrDownload,
  storageHealth,
} from '../lib/backup'
import { forceUpdate } from '../lib/update'
import {
  formatDuration,
  levelDistribution,
  levelOverTime,
  mostMissed,
  questionsPerDay,
  rollingFirstTryAccuracy,
  sessions,
  skillStats,
  vocabRows,
  weeklySummary,
} from '../lib/stats'
import { useStore } from '../store/useStore'
import { DAY, isoDate } from '../lib/util'

interface Props {
  /** The viewer page passes an imported file instead of the live save. */
  override?: SaveState
  onBack?: () => void
  title?: string
}

export function Parent({ override, onBack, title = 'Progress' }: Props) {
  const store = useStore()
  const save = override ?? store.save
  const readOnly = !!override

  const stats = skillStats(save)
  const derived = sessions(save)
  const weekAgo = Date.now() - 7 * DAY
  const thisWeek = derived.filter((s) => s.start > weekAgo)
  const { weeks, series } = levelOverTime(save)
  const missed = mostMissed(save)
  const stalled = stats.filter((s) => s.stalledDays !== null && s.stalledDays >= 14)
  const vocab = vocabRows(save)

  return (
    <div className="max-w-3xl mx-auto px-5 py-6 space-y-6">
      <button className="text-muted text-sm py-2" onClick={onBack ?? (() => store.go('home'))}>
        ← Back
      </button>
      <h1 className="text-2xl font-bold">{title}</h1>

      <section className="card p-4">
        <h2 className="text-sm uppercase tracking-wide text-muted mb-2">This week</h2>
        <p className="leading-relaxed">{weeklySummary(save)}</p>
      </section>

      <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Tile label="Current streak" value={`${save.streak.current}`} sub={`longest ${save.streak.longest}`} />
        <Tile label="Sessions this week" value={`${thisWeek.length}`} sub={`${derived.length} all time`} />
        <Tile label="Questions" value={save.totals.questions.toLocaleString()} sub={`${save.totals.deQuestions} in German`} />
        <Tile label="Time practising" value={formatDuration(save.totals.ms)} sub={`${save.xp.toLocaleString()} XP`} />
      </section>

      <Panel title="Skills at each level" hint="How many of the twelve skills sit at each rung.">
        <LevelDistribution dist={levelDistribution(save)} />
      </Panel>

      <Panel
        title="Level over time"
        hint="Weekly, one panel per skill. The clearest single picture of progress."
      >
        {weeks.length < 2 ? (
          <p className="text-sm text-muted">Two weeks of practice needed before this shows anything.</p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-5 gap-y-3">
            {stats.map((s) => (
              <div key={s.skillId}>
                <div className="flex items-baseline justify-between">
                  <span className="text-xs text-muted truncate">{s.name}</span>
                  <span className="text-xs tabular-nums" style={{ color: VIZ.primary }}>
                    {s.level}
                  </span>
                </div>
                <Sparkline values={series[s.skillId] ?? []} />
              </div>
            ))}
          </div>
        )}
      </Panel>

      <Panel
        title="First-attempt accuracy"
        hint="7-day rolling. The honest number — the two-attempt rule makes their experience much rosier than this. Above 95% and the app has gone too easy."
      >
        <LineChart
          data={rollingFirstTryAccuracy(save, 60).map((d) => ({ label: d.date.slice(5), value: d.value }))}
          domain={[0.5, 1]}
          format={(v) => `${Math.round(v * 100)}%`}
          band={{ from: 0.85, to: 0.9, label: 'target' }}
          refLine={{ at: 0.95, label: 'too easy' }}
        />
      </Panel>

      <Panel title="Hint rate by skill" hint="High accuracy plus high hint use is not mastery.">
        <BarRows
          color={VIZ.secondary}
          max={1}
          rows={stats.map((s) => ({
            label: s.name,
            value: s.hintRate,
            display: s.hintRate === null ? '—' : `${Math.round(s.hintRate * 100)}%`,
          }))}
        />
      </Panel>

      <Panel title="Median response time" hint="Should trend down as fluency builds.">
        <BarRows
          color={VIZ.tertiary}
          rows={stats.map((s) => ({
            label: s.name,
            value: s.medianMs,
            display: s.medianMs === null ? '—' : `${(s.medianMs / 1000).toFixed(1)}s`,
          }))}
        />
      </Panel>

      <Panel title="Activity" hint="Last 90 days.">
        <Heatmap counts={questionsPerDay(save)} days={90} />
      </Panel>

      <Panel title="Most-missed question types" hint="The most actionable thing on this page.">
        {missed.length === 0 ? (
          <p className="text-sm text-muted">Nothing missed yet.</p>
        ) : (
          <div className="space-y-3">
            {missed.map((m) => (
              <div key={m.qType} className="border-b border-edge pb-3 last:border-0 last:pb-0">
                <div className="flex justify-between gap-3 text-sm">
                  <span className="font-medium">{m.skillName}</span>
                  <span className="text-muted tabular-nums shrink-0">
                    missed {m.misses} of {m.seen}
                  </span>
                </div>
                <p className="text-sm text-muted mt-1">{m.example}</p>
              </div>
            ))}
          </div>
        )}
      </Panel>

      <Panel title="Skills that have stalled" hint="Practised, but no level change in 14 days.">
        {stalled.length === 0 ? (
          <p className="text-sm text-muted">Nothing stalled.</p>
        ) : (
          <ul className="space-y-1 text-sm">
            {stalled.map((s) => (
              <li key={s.skillId} className="flex justify-between">
                <span>{s.name}</span>
                <span className="text-muted">
                  level {s.level} · {s.stalledDays} days
                </span>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title="German vocabulary" hint={`${save.totals.deReserved} German questions had to be re-served in English.`}>
        {vocab.length === 0 ? (
          <p className="text-sm text-muted">No words introduced yet.</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="text-muted text-xs uppercase tracking-wide">
              <tr>
                <th className="text-left font-normal pb-1">Word</th>
                <th className="text-left font-normal pb-1">English</th>
                <th className="text-right font-normal pb-1">Seen</th>
                <th className="text-right font-normal pb-1">Missed</th>
              </tr>
            </thead>
            <tbody>
              {vocab.map((v) => (
                <tr key={v.de} className="border-t border-edge">
                  <td className="py-1">{v.de}</td>
                  <td className="py-1 text-muted">{v.en}</td>
                  <td className="py-1 text-right tabular-nums">{v.seen}</td>
                  <td className="py-1 text-right tabular-nums">{v.missed}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Panel>

      <Panel title="Session history" hint="Most recent first.">
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[420px]">
            <thead className="text-muted text-xs uppercase tracking-wide">
              <tr>
                <th className="text-left font-normal pb-1">Date</th>
                <th className="text-left font-normal pb-1">Mode</th>
                <th className="text-right font-normal pb-1">Qs</th>
                <th className="text-right font-normal pb-1">1st-try</th>
                <th className="text-right font-normal pb-1">Time</th>
              </tr>
            </thead>
            <tbody>
              {derived
                .slice(-25)
                .reverse()
                .map((s) => (
                  <tr key={s.start} className="border-t border-edge">
                    <td className="py-1">{s.date}</td>
                    <td className="py-1 text-muted capitalize">{s.mode}</td>
                    <td className="py-1 text-right tabular-nums">{s.questions}</td>
                    <td className="py-1 text-right tabular-nums">
                      {Math.round((s.firstTryCorrect / s.questions) * 100)}%
                    </td>
                    <td className="py-1 text-right tabular-nums">{Math.round(s.ms / 60000)}m</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <Panel title="Milestones">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {MILESTONES.map((m) => {
            const got = save.milestones.includes(m.id)
            return (
              <div key={m.id} className={`card p-3 text-center ${got ? '' : 'opacity-35'}`}>
                <div className="text-2xl">{m.icon}</div>
                <div className="text-xs font-medium mt-1">{m.title}</div>
              </div>
            )
          })}
        </div>
      </Panel>

      {!readOnly && <BackupPanel save={save} />}
      {!readOnly && <UpdatePanel />}
    </div>
  )
}

function UpdatePanel() {
  const [working, setWorking] = useState(false)
  return (
    <Panel
      title="App version"
      hint="Compare the code on the left against the commit just pushed to know for certain whether this device is current — no more guessing from how the app looks or behaves."
    >
      <p className="text-sm font-mono text-muted mb-3" data-testid="build-id">
        {__BUILD_ID__}
      </p>
      <button
        className="btn px-4 py-3 bg-card border border-edge disabled:opacity-50"
        disabled={working}
        onClick={async () => {
          setWorking(true)
          await forceUpdate()
          // forceUpdate() navigates away; this line only runs if it couldn't.
        }}
      >
        {working ? 'Updating…' : 'Check for the latest version'}
      </button>
    </Panel>
  )
}

function BackupPanel({ save }: { save: SaveState }) {
  const { importSave } = useStore()
  const fileRef = useRef<HTMLInputElement>(null)
  const [note, setNote] = useState<string | null>(null)
  // Once a day, offer a snapshot. Nothing is shown to them — this panel is only
  // reachable from the parent view.
  const due = isBackupDue(save)
  const [health, setHealth] = useState<StorageHealth | null>(null)
  const storageBroken = useStore((s) => s.storageBroken)

  useEffect(() => {
    void storageHealth().then(setHealth)
  }, [])

  return (
    <Panel
      title="Backup"
      hint="Local storage can be cleared by the browser. Export weekly; import merges and never rolls them backwards."
    >
      {health && (
        <div className="mb-4 space-y-1 text-sm">
          <Health
            ok={health.standalone}
            okText="Installed to the Home Screen"
            badText="Running in a Safari tab — add it to the Home Screen"
            why="Safari clears storage for tabs unused for seven days. Home Screen apps are treated far more durably."
          />
          <Health
            ok={health.persisted}
            okText="Storage marked durable by the browser"
            badText="Storage not marked durable"
            why="The app asks on every launch. Safari often grants it only after the app has been used a few times."
          />
          <Health
            ok={health.mirrored}
            okText="Second copy kept in IndexedDB"
            badText="No second copy yet — answer a question to create one"
            why="If localStorage is cleared, this is what the app restores from on the next launch."
          />
          {health.usedMb !== null && health.quotaMb !== null && (
            <p className="text-xs text-slate-500 pt-1">
              Using {health.usedMb} MB of about {health.quotaMb} MB available.
            </p>
          )}
        </div>
      )}

      {storageBroken && (
        <p className="text-sm text-soft mb-3">
          The browser is refusing to save right now. Export a backup before closing the app.
        </p>
      )}

      <div className="flex flex-wrap gap-3">
        <button
          className="btn px-4 py-3 bg-card border border-edge"
          onClick={async () => {
            const how = await shareOrDownload(save)
            // Only now is the backup real, so only now is it recorded.
            importSave(recordBackup(save))
            setNote(how === 'shared' ? 'Shared.' : 'Downloaded.')
          }}
        >
          Export
        </button>
        <button className="btn px-4 py-3 bg-card border border-edge" onClick={() => fileRef.current?.click()}>
          Import
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={async (e) => {
            const file = e.target.files?.[0]
            if (!file) return
            try {
              const incoming = await readBackupFile(file)
              importSave(importInto(save, incoming))
              setNote('Merged.')
            } catch {
              setNote('That file could not be read.')
            }
            e.target.value = ''
          }}
        />
        <a
          className="btn px-4 py-3 bg-card border border-edge self-center text-sm"
          href={`${location.pathname}#/viewer`}
        >
          Open viewer
        </a>
      </div>
      {due && (
        <p className="text-sm text-soft mt-3">
          It has been over a day since the last backup — worth exporting one now.
        </p>
      )}
      <p className="text-xs text-muted mt-3">
        Last backup: {save.lastBackupAt ? isoDate(save.lastBackupAt) : 'never'}
      </p>
      {note && <p className="text-sm text-accent mt-2">{note}</p>}
    </Panel>
  )
}

function Health({
  ok,
  okText,
  badText,
  why,
}: {
  ok: boolean
  okText: string
  badText: string
  why: string
}) {
  return (
    <div className="flex items-start gap-2">
      {/* Never a red cross: this panel is reachable by a child too. */}
      <span className={ok ? 'text-accent' : 'text-soft'} aria-hidden="true">
        {ok ? '✓' : '!'}
      </span>
      <div>
        <div className={ok ? '' : 'text-soft'}>{ok ? okText : badText}</div>
        {!ok && <div className="text-xs text-muted">{why}</div>}
      </div>
    </div>
  )
}

function Tile({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="card p-3">
      <div className="text-2xl font-bold tabular-nums">{value}</div>
      <div className="text-xs text-muted">{label}</div>
      {sub && <div className="text-[11px] text-slate-500 mt-0.5">{sub}</div>}
    </div>
  )
}

function Panel({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="card p-4">
      <h2 className="font-semibold">{title}</h2>
      {hint && <p className="text-xs text-muted mt-0.5 mb-3">{hint}</p>}
      {!hint && <div className="mb-3" />}
      {children}
    </section>
  )
}
