import type { Mode, SaveState } from '../types'
import { SKILL_IDS } from '../skills'
import { SessionEngine } from './session'
import { emptySave } from '../store/save'
import { seedQuestionIds } from '../lib/rng'
import { fastThreshold } from '../lib/util'

/**
 * A synthetic learner with a fixed true ability per skill. Used by the
 * simulation test that gates the adaptive engine, and by the tuning script.
 */
export interface SimLearner {
  ability: Record<string, number>
  /** Chance of getting it right on the second attempt after a hint. */
  secondChance: number
  rand: () => number
}

export function makeLearner(seed: number, abilityRange: [number, number] = [3, 8]): SimLearner {
  let s = seed >>> 0
  const rand = () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const [lo, hi] = abilityRange
  const ability = Object.fromEntries(SKILL_IDS.map((id) => [id, lo + rand() * (hi - lo)]))
  return { ability, secondChance: 0.5, rand }
}

/**
 * Logistic response model: even odds at exactly their ability level, near
 * certain two levels below, unlikely two levels above.
 */
export function pCorrect(learner: SimLearner, skillId: string, level: number): number {
  const d = level - learner.ability[skillId]
  return 1 / (1 + Math.exp(d / 0.8))
}

/** Slower as the question approaches and passes their ability. */
export function responseMs(learner: SimLearner, skillId: string, level: number): number {
  const d = level - learner.ability[skillId]
  const factor = 0.35 + 0.9 / (1 + Math.exp(-(d + 1)))
  return Math.round(fastThreshold(level) * factor * (0.8 + 0.4 * learner.rand()))
}

export interface SimSessionResult {
  mode: Mode
  answers: {
    skillId: string
    level: number
    firstTryCorrect: boolean
    eventual: boolean
    masteredLevel: number
    /** Which bucket served it — lets a test separate taught questions from safety nets. */
    bucket: string
  }[]
  maxConsecutiveMisses: number
  accuracy: number
  endedOnWin: boolean
  endedAtMastered: boolean
}

export function runSession(save: SaveState, learner: SimLearner, mode: Mode, length: number, topicSkillId?: string): SimSessionResult {
  const engine = new SessionEngine(save, { mode, length, topicSkillId })
  const answers: SimSessionResult['answers'] = []
  let consecutive = 0
  let maxConsecutive = 0
  let guard = 0

  for (;;) {
    if (guard++ > 200) break
    const served = engine.next()
    if (!served) break
    for (const term of served.introduceTerms) engine.introduceTerm(term)

    const { skillId, level } = served.question
    const p = pCorrect(learner, skillId, level)
    const firstTryCorrect = learner.rand() < p
    const secondTryCorrect = firstTryCorrect ? null : learner.rand() < learner.secondChance
    const eventual = firstTryCorrect || secondTryCorrect === true

    const result = engine.submit({
      firstTryCorrect,
      secondTryCorrect,
      hintUsed: !firstTryCorrect && learner.rand() < 0.4,
      ms: responseMs(learner, skillId, level),
    })

    // A German question re-served in English is not an outcome yet.
    if (result.reservedInEnglish) continue

    answers.push({
      skillId,
      level,
      bucket: served.bucket,
      firstTryCorrect,
      eventual,
      masteredLevel: Math.max(1, Math.min(save.skills[skillId].level, save.skills[skillId].highWaterMark) - 1),
    })
    if (eventual) {
      consecutive = 0
    } else {
      consecutive++
      maxConsecutive = Math.max(maxConsecutive, consecutive)
    }
  }

  engine.finish()

  const last = answers[answers.length - 1]
  const score = answers.reduce((s, a) => s + (a.firstTryCorrect ? 1 : a.eventual ? 0.5 : 0), 0)
  return {
    mode,
    answers,
    maxConsecutiveMisses: maxConsecutive,
    accuracy: answers.length ? score / answers.length : 1,
    endedOnWin: !!last && last.eventual,
    // "Mastered" here means at or below the level they have already shown they can do.
    endedAtMastered: !!last && last.level <= last.masteredLevel + 1,
  }
}

export interface SimRun {
  save: SaveState
  sessions: SimSessionResult[]
  totalAnswers: number
  firstTryAccuracy: number
  experiencedAccuracy: number
}

/** Run whole sessions until at least `minQuestions` have been answered. */
export function simulate(learner: SimLearner, minQuestions = 500, idSeed = 0x5eed): SimRun {
  // Reproducible end to end: the learner, Math.random (seeded by the caller)
  // and the question-variant source are all pinned.
  seedQuestionIds(idSeed)
  const save = emptySave()
  const sessions: SimSessionResult[] = []
  let total = 0
  let guard = 0
  while (total < minQuestions && guard++ < 500) {
    const mode: Mode = guard % 4 === 0 ? 'daily' : 'quick'
    const length = mode === 'daily' ? (guard % 8 === 0 ? 3 : 5) : 12
    const r = runSession(save, learner, mode, length)
    sessions.push(r)
    total += r.answers.length
  }
  const all = sessions.flatMap((s) => s.answers)
  return {
    save,
    sessions,
    totalAnswers: total,
    firstTryAccuracy: all.reduce((s, a) => s + (a.firstTryCorrect ? 1 : a.eventual ? 0.5 : 0), 0) / all.length,
    experiencedAccuracy: all.filter((a) => a.eventual).length / all.length,
  }
}

export interface SweepStats {
  sessions: number
  threeMiss: number
  notEndedOnWin: number
  belowFloor: number
  /**
   * Breaches of the rule the engine fully controls: after two consecutive
   * misses, the next question is level 1 of a strength skill. This one is
   * absolute — unlike the outcome, the engine decides it alone.
   */
  structuralBreaks: number
  taughtAccuracy: number
  overallAccuracy: number
}

/** Seed Math.random so a whole sweep is reproducible on any machine. */
export function seedGlobalRandom(seed: number): void {
  let s = seed >>> 0
  Math.random = () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const TAUGHT = ['confidence', 'stretch', 'due', 'strength']

/**
 * Run many independent simulated learners across many seeds. Guardrails that
 * depend on a learner's answer are rates, not certainties — no question is
 * guaranteed to be answered correctly — so they have to be measured over a
 * large sample rather than asserted absolutely.
 */
export function sweep(
  trials: number,
  learnersPerTrial: number,
  minQuestions = 500,
  abilityRange: [number, number] = [3, 8],
): SweepStats {
  const stats: SweepStats = {
    sessions: 0,
    threeMiss: 0,
    notEndedOnWin: 0,
    belowFloor: 0,
    structuralBreaks: 0,
    taughtAccuracy: 0,
    overallAccuracy: 0,
  }
  const taught: number[] = []
  const all: number[] = []

  for (let trial = 0; trial < trials; trial++) {
    seedGlobalRandom(1000 + trial * 7919)
    for (let i = 0; i < learnersPerTrial; i++) {
      const run = simulate(makeLearner(i * 977 + 13 + trial * 31, abilityRange), minQuestions, 0x5eed + trial * 101)
      for (const s of run.sessions) {
        stats.sessions++
        if (s.maxConsecutiveMisses >= 3) stats.threeMiss++
        if (!s.endedOnWin || !s.endedAtMastered) stats.notEndedOnWin++
        if (s.answers.length >= 8 && s.accuracy < 0.7) stats.belowFloor++

        for (let j = 2; j < s.answers.length; j++) {
          if (!s.answers[j - 1].eventual && !s.answers[j - 2].eventual) {
            if (s.answers[j].bucket !== 'recovery' || s.answers[j].level !== 1) stats.structuralBreaks++
          }
        }
        for (const a of s.answers) {
          const score = a.firstTryCorrect ? 1 : a.eventual ? 0.5 : 0
          all.push(score)
          if (TAUGHT.includes(a.bucket)) taught.push(score)
        }
      }
    }
  }

  const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length
  stats.taughtAccuracy = mean(taught)
  stats.overallAccuracy = mean(all)
  return stats
}
