import { create } from 'zustand'
import type { Mode, SaveState } from '../types'
import { SessionEngine, type ServedQuestion, type SessionSummary } from '../engine/session'
import {
  type LoadStatus,
  completeDaily,
  emptySave,
  load,
  mergeSaves,
  persist,
  progressOf,
  rotateBackup,
} from './save'
import { readMirror, writeMirror } from './durable'
import { markInstalled } from '../lib/backup'
import { checkMilestones, type Milestone } from '../lib/milestones'
import { answersMatch, isoDate } from '../lib/util'

export type Screen =
  | 'home'
  | 'daily-setup'
  | 'skills'
  | 'puzzle-setup'
  | 'kenken-setup'
  | 'crossmath-setup'
  | 'question'
  | 'summary'
  | 'vocab'
  | 'parent'
  | 'viewer'

/**
 * Phases of a single question. `hint` is the state after a first miss: it is
 * never a failure state, it just re-opens the input with a clue attached.
 */
export type Phase = 'glossary' | 'asking' | 'hint' | 'explain' | 'correct'

interface AppState {
  save: SaveState
  screen: Screen
  engine: SessionEngine | null
  served: ServedQuestion | null
  phase: Phase
  attempt: 1 | 2
  hintUsed: boolean
  clueOpen: boolean
  askedAt: number
  lastXp: number
  levelUp: { skillId: string; to: number } | null
  summary: SessionSummary | null
  freshMilestones: Milestone[]
  streakCounted: boolean
  /** The miss was on a German question: it is a vocabulary issue, not a maths one. */
  reserved: boolean

  /** How the save was read at boot. Drives the recovery banner. */
  loadStatus: LoadStatus
  /** True once the IndexedDB mirror has been consulted. */
  hydrated: boolean
  /** Set when storage refuses writes, so the parent view can say so. */
  storageBroken: boolean

  go: (screen: Screen) => void
  startSession: (mode: Mode, length: number, topicSkillId?: string, pinnedLevel?: number) => void
  acknowledgeGlossary: () => void
  showClue: () => void
  answer: (value: string) => void
  advance: () => void
  endEarly: () => void
  importSave: (save: SaveState) => void
  reload: () => void
  hydrate: () => Promise<void>
}

/**
 * Write after every answer. localStorage is the synchronous path the next
 * launch reads; the IndexedDB mirror is what survives when localStorage does
 * not. A refused write means the guard caught a regression — that is the
 * system working, but it also means storage now disagrees with memory, so it
 * is surfaced rather than swallowed.
 */
function commit(save: SaveState) {
  const result = persist(save)
  if (result.ok) {
    // Fire and forget: a slow disk must never stall the next question.
    void writeMirror(save)
    // The "previous install, but the save looks empty" restore offer should
    // mean genuine data loss, not "this origin merely loaded once before." It
    // used to be written unconditionally on every app mount, which meant any
    // repeated fresh install/test — clearing site data, trying a new browser,
    // a new device — set it with zero actual progress behind it, so the very
    // next empty-save load anywhere wrongly offered to restore something
    // that was never really there. Recording it here instead, gated on
    // genuine progress actually existing, means the flag can only ever be
    // true when there is something real to have lost.
    if (save.totals.questions > 0) void markInstalled()
  }
  if (!result.ok && !result.refused) {
    useStore.setState({ storageBroken: true })
  }
  return result
}

const boot = load()

export const useStore = create<AppState>((set, get) => ({
  save: boot.save,
  screen: 'home',
  engine: null,
  served: null,
  phase: 'asking',
  attempt: 1,
  hintUsed: false,
  clueOpen: false,
  askedAt: Date.now(),
  lastXp: 0,
  levelUp: null,
  summary: null,
  freshMilestones: [],
  streakCounted: false,
  reserved: false,
  loadStatus: boot.status,
  hydrated: false,
  storageBroken: false,

  go: (screen) => set({ screen }),

  startSession: (mode, length, topicSkillId, pinnedLevel) => {
    const save = get().save
    const engine = new SessionEngine(save, { mode, length, topicSkillId, pinnedLevel })
    set({ engine, summary: null, freshMilestones: [], levelUp: null, lastXp: 0 })
    const served = engine.next()
    if (!served) return
    set({
      screen: 'question',
      served,
      phase: served.introduceTerms.length ? 'glossary' : 'asking',
      attempt: 1,
      hintUsed: false,
      clueOpen: false,
      askedAt: Date.now(),
    })
  },

  acknowledgeGlossary: () => {
    const { engine, served } = get()
    if (!engine || !served) return
    for (const term of served.introduceTerms) engine.introduceTerm(term)
    commit(get().save)
    set({ phase: 'asking', askedAt: Date.now(), save: { ...get().save } })
  },

  showClue: () => set({ clueOpen: true, hintUsed: true }),

  answer: (value) => {
    const { engine, served, attempt, hintUsed, askedAt } = get()
    if (!engine || !served) return
    const correct = answersMatch(value, served.question.answer)

    if (correct) {
      const ms = Date.now() - askedAt
      const result = engine.submit({
        firstTryCorrect: attempt === 1,
        secondTryCorrect: attempt === 1 ? null : true,
        hintUsed,
        ms,
      })
      const save = get().save
      const fresh = checkMilestones(save)
      commit(save)
      set({
        phase: 'correct',
        lastXp: result.xpEarned,
        levelUp: result.levelUp,
        freshMilestones: fresh,
        reserved: false,
        save: { ...save },
      })
      return
    }

    // First miss is never a failure state: a clue, and the input re-opens.
    if (attempt === 1) {
      set({ attempt: 2, phase: 'hint', clueOpen: true, hintUsed: true })
      return
    }

    // Second miss: the worked explanation, in neutral colours, then move on.
    const ms = Date.now() - askedAt
    const result = engine.submit({
      firstTryCorrect: false,
      secondTryCorrect: false,
      hintUsed,
      ms,
    })
    const save = get().save
    commit(save)
    set({
      phase: 'explain',
      lastXp: 0,
      levelUp: null,
      // A German miss is a vocabulary issue: the same question comes straight
      // back in English, and the answer is not revealed in between.
      reserved: result.reservedInEnglish,
      save: { ...save },
    })
  },

  advance: () => {
    const { engine } = get()
    if (!engine) return
    const served = engine.next()
    if (!served) {
      const summary = engine.finish()
      const save = get().save
      // A session boundary is a good recovery point for the backup slot.
      rotateBackup(save)
      let streakCounted = false
      if (engine.config.mode === 'daily') {
        streakCounted = completeDaily(save, isoDate()).counted
      }
      const fresh = checkMilestones(save)
      commit(save)
      set({
        screen: 'summary',
        summary,
        served: null,
        streakCounted,
        freshMilestones: [...get().freshMilestones, ...fresh],
        save: { ...save },
      })
      return
    }
    set({
      served,
      phase: served.introduceTerms.length ? 'glossary' : 'asking',
      attempt: 1,
      hintUsed: false,
      clueOpen: false,
      askedAt: Date.now(),
      lastXp: 0,
      levelUp: null,
      reserved: false,
    })
  },

  endEarly: () => {
    const { engine } = get()
    if (!engine) return set({ screen: 'home' })
    const summary = engine.finish()
    const save = get().save
    commit(save)
    set({ screen: 'summary', summary, served: null, save: { ...save } })
  },

  importSave: (save) => {
    // An import is deliberate, and mergeSaves already takes the maxima, so it
    // bypasses the regression guard.
    persist(save, { force: true })
    void writeMirror(save)
    rotateBackup(save)
    set({ save, loadStatus: 'loaded', storageBroken: false })
  },

  reload: () => {
    const r = load()
    set({ save: r.save, loadStatus: r.status })
  },

  /**
   * Consult the IndexedDB mirror once at startup.
   *
   * Two jobs. If localStorage was cleared or unreadable, the mirror is the
   * only copy left and is adopted wholesale. If both exist, they are merged —
   * mergeSaves takes the higher of every counter, so this can only ever move
   * progress forwards.
   */
  hydrate: async () => {
    if (get().hydrated) return
    const mirror = await readMirror()
    const current = get().save
    const status = get().loadStatus

    if (!mirror) {
      // Nothing to recover from. Seed the mirror from what we have, so the
      // next eviction has something to fall back to.
      if (status === 'loaded' || status === 'recovered') void writeMirror(current)
      set({ hydrated: true })
      return
    }

    const lostLocal = status === 'new' || status === 'failed'
    const mirrorProgress = progressOf(mirror)
    const localProgress = progressOf(current)
    const mirrorIsBetter =
      mirrorProgress.questions > localProgress.questions ||
      mirrorProgress.xp > localProgress.xp ||
      mirrorProgress.mastery > localProgress.mastery

    if (!lostLocal && !mirrorIsBetter) {
      set({ hydrated: true })
      return
    }

    const restored = lostLocal ? mirror : mergeSaves(current, mirror)
    persist(restored, { force: true })
    rotateBackup(restored)
    set({
      save: restored,
      hydrated: true,
      loadStatus: lostLocal ? 'recovered' : 'loaded',
      storageBroken: false,
    })
  },
}))

export function freshSave(): SaveState {
  return emptySave()
}
