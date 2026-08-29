import { create } from 'zustand'
import type { Mode, SaveState } from '../types'
import { SessionEngine, type ServedQuestion, type SessionSummary } from '../engine/session'
import { completeDaily, emptySave, load, persist } from './save'
import { checkMilestones, type Milestone } from '../lib/milestones'
import { answersMatch, isoDate } from '../lib/util'

export type Screen =
  | 'home'
  | 'daily-setup'
  | 'skills'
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

  go: (screen: Screen) => void
  startSession: (mode: Mode, length: number, topicSkillId?: string) => void
  acknowledgeGlossary: () => void
  showClue: () => void
  answer: (value: string) => void
  advance: () => void
  endEarly: () => void
  importSave: (save: SaveState) => void
  reload: () => void
}

function commit(save: SaveState) {
  persist(save)
}

export const useStore = create<AppState>((set, get) => ({
  save: load(),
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

  go: (screen) => set({ screen }),

  startSession: (mode, length, topicSkillId) => {
    const save = get().save
    const engine = new SessionEngine(save, { mode, length, topicSkillId })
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
    commit(save)
    set({ save })
  },

  reload: () => set({ save: load() }),
}))

export function freshSave(): SaveState {
  return emptySave()
}
