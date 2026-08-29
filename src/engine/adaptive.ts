import type { Answer, SkillState } from '../types'
import { getSkill } from '../skills'
import { clamp, fastThreshold, median } from '../lib/util'

export const WINDOW_SIZE = 8
/** Weak skills promote more slowly: 4 consecutive correct, not 3. */
export const PROMOTE_STREAK = 3
export const PROMOTE_STREAK_WEAK = 4
export const MAX_LEVEL_UPS_PER_SESSION = 3

export function initialSkillState(skillId: string): SkillState {
  return {
    skillId,
    level: 1,
    levelProgress: 0,
    window: [],
    dueAt: null,
    srsStage: 0,
    totalSeen: 0,
    totalCorrect: 0,
    highWaterMark: 1,
    reviewQueue: [],
  }
}

export function promoteStreakFor(skillId: string): number {
  return getSkill(skillId).kind === 'weak' ? PROMOTE_STREAK_WEAK : PROMOTE_STREAK
}

/**
 * A level they reliably succeeds at. Recovery mode, session closers and
 * resurfaced review items all serve from here.
 */
export function masteredLevel(state: SkillState): number {
  return Math.max(1, Math.min(state.level, state.highWaterMark) - 1)
}

/** A skill never demotes below highWaterMark - 2, so a bad day can't erase a month. */
export function demotionFloor(state: SkillState): number {
  return Math.max(1, state.highWaterMark - 2)
}

/**
 * Answers that actually probe the frontier. Questions served *below* the
 * current level are confidence work — they are expected to get them right, so
 * they carry no information about whether the level should move. Counting
 * them would ratchet the level upward with nothing able to bring it back.
 */
function frontierProbes(window: Answer[], level: number): Answer[] {
  return window.filter((a) => a.level >= level)
}

function trailingRun(probes: Answer[], want: 'correct' | 'miss'): number {
  let n = 0
  for (let i = probes.length - 1; i >= 0; i--) {
    const a = probes[i]
    if (want === 'correct') {
      if (!a.correct) break
    } else {
      // A second-attempt-correct is a partial success: it never extends a
      // miss streak, so it can never drive a demotion.
      if (a.correct || a.resolved) break
    }
    n++
  }
  return n
}

/** Partial successes score half — honest, but never punishing. */
function weightedAccuracy(answers: Answer[]): number {
  if (answers.length === 0) return 1
  const score = answers.reduce((sum, a) => sum + (a.correct ? 1 : a.resolved ? 0.5 : 0), 0)
  return score / answers.length
}

export interface LevelChange {
  kind: 'promote' | 'fast_track' | 'demote' | 'hold'
  from: number
  to: number
}

export interface RecordOptions {
  /** One fast-track per session, so a lucky run can't launch them to level 9. */
  fastTrackUsed: boolean
  /** One level-up per skill per session. */
  levelledUpThisSession: boolean
  /** At most three level-ups across all skills per session. */
  sessionLevelUps: number
}

export interface RecordResult {
  state: SkillState
  change: LevelChange
}

/**
 * Evaluate promotion / demotion after a single answer, for one skill only.
 * Pure: takes a state, returns a new one.
 */
export function recordAnswer(state: SkillState, answer: Answer, opts: RecordOptions): RecordResult {
  const window = [...state.window, answer].slice(-WINDOW_SIZE)
  const level = state.level
  const next: SkillState = {
    ...state,
    window,
    totalSeen: state.totalSeen + 1,
    totalCorrect: state.totalCorrect + (answer.correct ? 1 : 0),
  }

  const probes = frontierProbes(window, level)
  const streakCorrect = trailingRun(probes, 'correct')
  const streakMiss = trailingRun(probes, 'miss')
  const last5 = probes.slice(-5)
  const acc5 = weightedAccuracy(last5)
  const threshold = fastThreshold(level)
  const medianMs = median(last5.map((a) => a.ms))
  const required = promoteStreakFor(state.skillId)

  const canLevelUp =
    !opts.levelledUpThisSession && opts.sessionLevelUps < MAX_LEVEL_UPS_PER_SESSION && level < 10

  // Fast-track: three consecutive correct, all of them comfortably fast.
  const lastThree = probes.slice(-3)
  const fastTrackReady =
    streakCorrect >= 3 &&
    lastThree.length === 3 &&
    lastThree.every((a) => a.correct && a.ms < threshold * 0.5)

  let change: LevelChange = { kind: 'hold', from: level, to: level }

  if (canLevelUp && fastTrackReady && !opts.fastTrackUsed) {
    change = { kind: 'fast_track', from: level, to: clamp(level + 2, 1, 10) }
  } else if (
    canLevelUp &&
    (streakCorrect >= required || (last5.length >= 5 && acc5 >= 0.8 && medianMs < threshold))
  ) {
    change = { kind: 'promote', from: level, to: clamp(level + 1, 1, 10) }
  } else if (streakMiss >= 2 || (last5.length >= 5 && acc5 < 0.4)) {
    const to = Math.max(demotionFloor(state), level - 1)
    if (to < level) change = { kind: 'demote', from: level, to }
  }

  if (change.to !== change.from) {
    next.level = change.to
    next.levelProgress = 0
    next.highWaterMark = Math.max(state.highWaterMark, change.to)
    // Start the new level with a clean window: answers from the old level
    // must not immediately re-trigger a move in either direction.
    next.window = []
  } else {
    // The ring only ever fills. It never runs backwards on a miss — a level
    // that isn't advancing is the only signal they should get.
    const progress = Math.round((streakCorrect / required) * 100)
    next.levelProgress = clamp(Math.max(state.levelProgress, progress), 0, 100)
  }

  return { state: next, change }
}

/** Rolling first-attempt accuracy over a skill's window. */
export function skillAccuracy(state: SkillState): number {
  return weightedAccuracy(state.window)
}
