import type { SaveState } from '../types'
import { SKILL_IDS } from '../skills'
import { initialSkillState } from '../engine/adaptive'
import { isoDate } from '../lib/util'

export const STORAGE_KEY = 'mathquest.v1'
/** Rolling previous-good copy, so a corrupt primary is not the end of it. */
export const BACKUP_KEY = 'mathquest.v1.bak'
export const MAX_EVENTS = 5000

export function emptySave(now = Date.now()): SaveState {
  return {
    version: 1,
    skills: Object.fromEntries(SKILL_IDS.map((id) => [id, initialSkillState(id)])),
    streak: { current: 0, longest: 0, lastCompleted: '', freezes: 0 },
    dailyLog: {},
    vocab: {},
    xp: 0,
    milestones: [],
    events: [],
    totals: { questions: 0, firstTryCorrect: 0, hints: 0, ms: 0, sessions: 0, deQuestions: 0, deReserved: 0 },
    levelHistory: {},
    lastBackupAt: 0,
    createdAt: now,
  }
}

/** Fills in anything a older or hand-edited save is missing. */
export function migrate(raw: unknown): SaveState {
  const base = emptySave()
  if (!raw || typeof raw !== 'object') return base
  const s = raw as Partial<SaveState>
  const skills = { ...base.skills }
  for (const id of SKILL_IDS) {
    const incoming = s.skills?.[id]
    if (incoming) {
      skills[id] = {
        ...base.skills[id],
        ...incoming,
        window: incoming.window ?? [],
        reviewQueue: incoming.reviewQueue ?? [],
        highWaterMark: incoming.highWaterMark ?? incoming.level ?? 1,
      }
    }
  }
  return {
    ...base,
    ...s,
    version: 1,
    skills,
    streak: { ...base.streak, ...(s.streak ?? {}) },
    totals: { ...base.totals, ...(s.totals ?? {}) },
    dailyLog: s.dailyLog ?? {},
    vocab: s.vocab ?? {},
    milestones: s.milestones ?? [],
    events: (s.events ?? []).slice(-MAX_EVENTS),
    levelHistory: s.levelHistory ?? {},
  }
}

/**
 * Lifetime progress, used to decide whether one save is behind another.
 *
 * `totals` are monotonic by design — they are kept apart from the event log
 * precisely so that trimming the log never loses them — which makes them a
 * safe basis for "is this save a regression?".
 */
export interface Progress {
  questions: number
  xp: number
  mastery: number
}

export function progressOf(save: SaveState): Progress {
  return {
    questions: save.totals.questions,
    xp: save.xp,
    mastery: SKILL_IDS.reduce((sum, id) => sum + (save.skills[id]?.highWaterMark ?? 1), 0),
  }
}

/** True when `next` would lose lifetime progress that `prev` already had. */
export function isRegression(prev: Progress, next: Progress): boolean {
  return next.questions < prev.questions || next.xp < prev.xp || next.mastery < prev.mastery
}

export type LoadStatus =
  | 'loaded' // a real save was read
  | 'new' // nothing stored yet; a genuine first run
  | 'recovered' // the primary was unusable, the backup slot supplied it
  | 'failed' // storage could not be read at all

export interface LoadResult {
  save: SaveState
  status: LoadStatus
}

function readSlot(key: string): SaveState | null {
  const raw = localStorage.getItem(key)
  if (!raw) return null
  return migrate(JSON.parse(raw))
}

/**
 * Read the save, and say how it went.
 *
 * The status matters as much as the state. A failed read used to be
 * indistinguishable from a first run, so the app would carry on with an empty
 * save and the next answer would write it straight over the real one — one
 * transient read error turning into permanent loss. Callers must not persist
 * over a 'failed' load.
 */
export function load(): LoadResult {
  let primaryError = false
  try {
    const primary = readSlot(STORAGE_KEY)
    if (primary) return { save: primary, status: 'loaded' }
  } catch {
    primaryError = true
  }

  // Primary missing or corrupt — try the rolling backup before concluding
  // anything, because concluding "new" is destructive.
  try {
    const backup = readSlot(BACKUP_KEY)
    if (backup) return { save: backup, status: 'recovered' }
  } catch {
    primaryError = true
  }

  if (primaryError) return { save: emptySave(), status: 'failed' }

  // Storage is readable and genuinely holds nothing.
  try {
    localStorage.setItem(STORAGE_KEY + '.probe', '1')
    localStorage.removeItem(STORAGE_KEY + '.probe')
    return { save: emptySave(), status: 'new' }
  } catch {
    return { save: emptySave(), status: 'failed' }
  }
}

export interface PersistResult {
  ok: boolean
  /** Refused because the write would have lost progress. */
  refused: boolean
}

/**
 * Written after every answer — an app closed mid-session loses nothing.
 *
 * Refuses any write that would reduce lifetime progress. That single guard is
 * what stops a bad read from cascading into data loss: the empty save simply
 * never reaches storage. `force` is for the two cases where a smaller save is
 * the intent — an explicit reset, and adopting a recovered mirror.
 */
export function persist(save: SaveState, opts: { force?: boolean } = {}): PersistResult {
  try {
    if (!opts.force) {
      const raw = localStorage.getItem(STORAGE_KEY)
      if (raw) {
        const stored = migrate(JSON.parse(raw))
        if (isRegression(progressOf(stored), progressOf(save))) {
          return { ok: false, refused: true }
        }
      }
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(save))
    return { ok: true, refused: false }
  } catch {
    // Storage full or blocked. The IndexedDB mirror is the fallback, and the
    // parent view surfaces export.
    return { ok: false, refused: false }
  }
}

/** Snapshot the current primary into the backup slot, at session boundaries. */
export function rotateBackup(save: SaveState): void {
  try {
    localStorage.setItem(BACKUP_KEY, JSON.stringify(save))
  } catch {
    /* best effort */
  }
}

/**
 * Merge an imported backup: the higher highWaterMark wins and event logs are
 * unioned, so restoring an old backup can never roll them backwards.
 */
export function mergeSaves(current: SaveState, incoming: SaveState): SaveState {
  const merged = emptySave()

  for (const id of SKILL_IDS) {
    const a = current.skills[id] ?? merged.skills[id]
    const b = incoming.skills[id] ?? merged.skills[id]
    const better = b.highWaterMark > a.highWaterMark ? b : a
    merged.skills[id] = {
      ...better,
      highWaterMark: Math.max(a.highWaterMark, b.highWaterMark),
      level: Math.max(a.level, b.level),
      totalSeen: Math.max(a.totalSeen, b.totalSeen),
      totalCorrect: Math.max(a.totalCorrect, b.totalCorrect),
      // Keep whichever review queue is longer; losing a review is harmless,
      // losing progress is not.
      reviewQueue: a.reviewQueue.length >= b.reviewQueue.length ? a.reviewQueue : b.reviewQueue,
    }
  }

  const seen = new Set<string>()
  const events = [...current.events, ...incoming.events]
    .filter((e) => {
      const key = `${e.t}|${e.skillId}|${e.qType}`
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
    .sort((a, b) => a.t - b.t)
    .slice(-MAX_EVENTS)

  const vocab = { ...incoming.vocab }
  for (const [term, v] of Object.entries(current.vocab)) {
    const other = vocab[term]
    vocab[term] = other
      ? { introduced: Math.min(v.introduced, other.introduced), seen: Math.max(v.seen, other.seen), missed: Math.max(v.missed, other.missed) }
      : v
  }

  return {
    ...merged,
    skills: merged.skills,
    events,
    vocab,
    dailyLog: { ...incoming.dailyLog, ...current.dailyLog },
    levelHistory: { ...incoming.levelHistory, ...current.levelHistory },
    milestones: [...new Set([...current.milestones, ...incoming.milestones])],
    xp: Math.max(current.xp, incoming.xp),
    streak: current.streak.longest >= incoming.streak.longest ? current.streak : incoming.streak,
    totals: {
      questions: Math.max(current.totals.questions, incoming.totals.questions),
      firstTryCorrect: Math.max(current.totals.firstTryCorrect, incoming.totals.firstTryCorrect),
      hints: Math.max(current.totals.hints, incoming.totals.hints),
      ms: Math.max(current.totals.ms, incoming.totals.ms),
      sessions: Math.max(current.totals.sessions, incoming.totals.sessions),
      deQuestions: Math.max(current.totals.deQuestions, incoming.totals.deQuestions),
      deReserved: Math.max(current.totals.deReserved, incoming.totals.deReserved),
    },
    createdAt: Math.min(current.createdAt, incoming.createdAt),
    lastBackupAt: Math.max(current.lastBackupAt, incoming.lastBackupAt),
  }
}

/** Streak bookkeeping. Showing up is what counts, not being right. */
export function completeDaily(save: SaveState, today = isoDate()): { counted: boolean } {
  if (save.streak.lastCompleted === today) return { counted: false } // practice run
  const last = save.streak.lastCompleted
  if (!last) {
    save.streak.current = 1
  } else {
    const gap = dayGap(last, today)
    if (gap === 1) {
      save.streak.current += 1
    } else if (gap > 1) {
      // A banked freeze absorbs one missed day.
      const missed = gap - 1
      if (missed <= save.streak.freezes) {
        save.streak.freezes -= missed
        save.streak.current += 1
      } else {
        save.streak.current = 1
      }
    }
  }
  save.streak.longest = Math.max(save.streak.longest, save.streak.current)
  save.streak.lastCompleted = today
  // One freeze earned per 7-day streak, at most 2 banked.
  if (save.streak.current > 0 && save.streak.current % 7 === 0) {
    save.streak.freezes = Math.min(2, save.streak.freezes + 1)
  }
  return { counted: true }
}

function dayGap(a: string, b: string): number {
  const [ay, am, ad] = a.split('-').map(Number)
  const [by, bm, bd] = b.split('-').map(Number)
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86400000)
}
