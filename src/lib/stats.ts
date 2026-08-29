import type { SaveState } from '../types'
import { SKILL_IDS, generateQuestion, getSkill } from '../skills'
import { VOCAB_BY_DE } from '../i18n/vocab'
import { DAY, daysBetween, isoDate, median } from './util'

/** Events more than this far apart belong to different sittings. */
const SESSION_GAP_MS = 20 * 60 * 1000

export interface DerivedSession {
  start: number
  end: number
  date: string
  mode: string
  questions: number
  firstTryCorrect: number
  ms: number
}

export function sessions(save: SaveState): DerivedSession[] {
  const out: DerivedSession[] = []
  let current: DerivedSession | null = null
  for (const e of save.events) {
    if (!current || e.t - current.end > SESSION_GAP_MS) {
      if (current) out.push(current)
      current = { start: e.t, end: e.t, date: isoDate(e.t), mode: e.mode, questions: 0, firstTryCorrect: 0, ms: 0 }
    }
    current.end = e.t
    current.questions++
    if (e.firstTryCorrect) current.firstTryCorrect++
    current.ms += e.ms
  }
  if (current) out.push(current)
  return out
}

export function questionsPerDay(save: SaveState): Record<string, number> {
  const counts: Record<string, number> = {}
  for (const e of save.events) {
    const d = isoDate(e.t)
    counts[d] = (counts[d] ?? 0) + 1
  }
  return counts
}

export function levelDistribution(save: SaveState): number[] {
  const dist = new Array(10).fill(0)
  for (const id of SKILL_IDS) dist[save.skills[id].level - 1]++
  return dist
}

/** Level over time, weekly resolution, one series per skill. */
export function levelOverTime(save: SaveState): { weeks: string[]; series: Record<string, number[]> } {
  const dates = Object.keys(save.levelHistory).sort()
  if (dates.length === 0) return { weeks: [], series: {} }
  const byWeek = new Map<string, Record<string, number>>()
  for (const d of dates) {
    const week = weekKey(d)
    // The last snapshot in a week wins.
    byWeek.set(week, save.levelHistory[d])
  }
  const weeks = [...byWeek.keys()].sort()
  const series: Record<string, number[]> = {}
  for (const id of SKILL_IDS) {
    let last = 1
    series[id] = weeks.map((w) => {
      const v = byWeek.get(w)?.[id]
      if (typeof v === 'number') last = v
      return last
    })
  }
  return { weeks, series }
}

function weekKey(date: string): string {
  const [y, m, d] = date.split('-').map(Number)
  const t = Date.UTC(y, m - 1, d)
  const dow = new Date(t).getUTCDay()
  const monday = t - ((dow + 6) % 7) * DAY
  return isoDate(monday)
}

/**
 * First-attempt accuracy, 7-day rolling. The honest number — the two-attempt
 * rule means their visible experience is much rosier than this line. If it
 * climbs above 95%, the app has gone too easy.
 */
export function rollingFirstTryAccuracy(save: SaveState, days = 90): { date: string; value: number | null }[] {
  const out: { date: string; value: number | null }[] = []
  const now = Date.now()
  for (let i = days - 1; i >= 0; i--) {
    const end = now - i * DAY
    const start = end - 7 * DAY
    const window = save.events.filter((e) => e.t > start && e.t <= end)
    out.push({
      date: isoDate(end),
      value: window.length >= 5 ? window.filter((e) => e.firstTryCorrect).length / window.length : null,
    })
  }
  return out
}

export interface SkillStat {
  skillId: string
  name: string
  level: number
  highWaterMark: number
  seen: number
  firstTryAccuracy: number | null
  hintRate: number | null
  medianMs: number | null
  stalledDays: number | null
}

export function skillStats(save: SaveState): SkillStat[] {
  return SKILL_IDS.map((id) => {
    const events = save.events.filter((e) => e.skillId === id)
    const st = save.skills[id]
    return {
      skillId: id,
      name: getSkill(id).name_en,
      level: st.level,
      highWaterMark: st.highWaterMark,
      seen: st.totalSeen,
      firstTryAccuracy: events.length ? events.filter((e) => e.firstTryCorrect).length / events.length : null,
      hintRate: events.length ? events.filter((e) => e.hintUsed).length / events.length : null,
      medianMs: events.length ? median(events.map((e) => e.ms)) : null,
      stalledDays: stalledFor(save, id),
    }
  })
}

/** Days since this skill's level last moved, if it is being practised. */
function stalledFor(save: SaveState, skillId: string): number | null {
  const dates = Object.keys(save.levelHistory).sort()
  if (dates.length < 2) return null
  const today = isoDate()
  const recent = save.events.filter((e) => e.skillId === skillId && e.t > Date.now() - 14 * DAY)
  if (recent.length < 3) return null // not practised enough to call it stalled
  let lastChange = dates[0]
  for (let i = 1; i < dates.length; i++) {
    if (save.levelHistory[dates[i]][skillId] !== save.levelHistory[dates[i - 1]][skillId]) {
      lastChange = dates[i]
    }
  }
  return daysBetween(lastChange, today)
}

export interface MissedType {
  qType: string
  skillId: string
  skillName: string
  misses: number
  seen: number
  example: string
}

/** Most-missed question types, ranked. The most actionable thing on the page. */
export function mostMissed(save: SaveState, limit = 8): MissedType[] {
  const agg = new Map<string, { skillId: string; level: number; misses: number; seen: number }>()
  for (const e of save.events) {
    const cur = agg.get(e.qType) ?? { skillId: e.skillId, level: e.level, misses: 0, seen: 0 }
    cur.seen++
    if (!e.firstTryCorrect) cur.misses++
    cur.level = e.level
    agg.set(e.qType, cur)
  }
  return [...agg.entries()]
    .filter(([, v]) => v.misses > 0)
    .sort((a, b) => b[1].misses - a[1].misses || b[1].seen - a[1].seen)
    .slice(0, limit)
    .map(([qType, v]) => ({
      qType,
      skillId: v.skillId,
      skillName: getSkill(v.skillId).name_en,
      misses: v.misses,
      seen: v.seen,
      example: exampleFor(v.skillId, v.level, qType),
    }))
}

/** Regenerate a sample of a question type by searching seeds for a match. */
export function exampleFor(skillId: string, level: number, qType: string): string {
  for (let seed = 1; seed < 80; seed++) {
    try {
      const q = generateQuestion(skillId, level, seed * 7919)
      if (q.qType === qType) return q.prompt_en
    } catch {
      break
    }
  }
  return '—'
}

export interface VocabRow {
  de: string
  en: string
  seen: number
  missed: number
  introduced: number
}

export function vocabRows(save: SaveState): VocabRow[] {
  return Object.entries(save.vocab)
    .map(([de, v]) => ({
      de,
      en: VOCAB_BY_DE[de]?.en ?? '',
      seen: v.seen,
      missed: v.missed,
      introduced: v.introduced,
    }))
    .sort((a, b) => a.introduced - b.introduced)
}

export function formatDuration(ms: number): string {
  const mins = Math.round(ms / 60000)
  if (mins < 60) return `${mins} min`
  const h = Math.floor(mins / 60)
  return `${h} h ${mins % 60} min`
}

/**
 * The weekly paragraph. Generated from the event log with simple rules — it is
 * the only part of the dashboard you will reliably read.
 */
export function weeklySummary(save: SaveState, now = Date.now()): string {
  const since = now - 7 * DAY
  const week = save.events.filter((e) => e.t > since)
  if (week.length === 0) return 'No practice yet this week.'

  const parts: string[] = []
  const weekSessions = sessions(save).filter((s) => s.start > since)
  parts.push(
    `This week: ${weekSessions.length} session${weekSessions.length === 1 ? '' : 's'}, ${week.length} question${week.length === 1 ? '' : 's'}, ${save.streak.current}-day streak.`,
  )

  // Skills that moved, using the level snapshots either side of the week.
  const dates = Object.keys(save.levelHistory).sort()
  const before = dates.filter((d) => new Date(d).getTime() <= since).pop()
  const after = dates[dates.length - 1]
  if (before && after && before !== after) {
    const moved = SKILL_IDS.filter((id) => save.levelHistory[after][id] > save.levelHistory[before][id])
    for (const id of moved.slice(0, 2)) {
      parts.push(
        `${getSkill(id).name_en} went from level ${save.levelHistory[before][id]} to level ${save.levelHistory[after][id]}.`,
      )
    }
  }

  // A stalled skill with heavy hint use is the thing worth sitting down over.
  const stats = skillStats(save)
  const stuck = stats
    .filter((s) => s.stalledDays !== null && s.stalledDays >= 14)
    .sort((a, b) => (b.hintRate ?? 0) - (a.hintRate ?? 0))[0]
  if (stuck) {
    const weekEvents = week.filter((e) => e.skillId === stuck.skillId)
    const hints = weekEvents.filter((e) => e.hintUsed).length
    parts.push(
      `${stuck.name} has not moved in two weeks${weekEvents.length ? ` and they used a hint on ${hints} of ${weekEvents.length} of them` : ''} — worth doing a few together.`,
    )
  }

  const newWords = Object.values(save.vocab).filter((v) => v.introduced > since).length
  if (newWords > 0) parts.push(`Learned ${newWords} new German word${newWords === 1 ? '' : 's'}.`)

  return parts.join(' ')
}
