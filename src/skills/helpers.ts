import type { AnswerType, CrossMathPuzzle, KenKenPuzzle, Question, RNG, ScaffoldStep } from '../types'
import { fastThreshold } from '../lib/util'

export interface QSpec {
  skillId: string
  level: number
  qType: string
  prompt_en: string
  prompt_de: string
  answer: string | number
  answerType?: AnswerType
  choices?: string[]
  hint?: string
  explanation: string
  vocabDe?: string[]
  steps?: ScaffoldStep[]
  /** Weak skills get more thinking time before an answer counts as "fast". */
  thresholdMultiplier?: number
  /** KenKen only. */
  grid?: KenKenPuzzle
  /** CrossMath only. */
  crossmath?: CrossMathPuzzle
}

export function mkQuestion(spec: QSpec, rng: RNG): Question {
  return {
    id: `${spec.skillId}-${spec.level}-${spec.qType}-${rng.int(0, 1_000_000_000)}`,
    skillId: spec.skillId,
    level: spec.level,
    prompt_en: spec.prompt_en,
    prompt_de: spec.prompt_de,
    answer: spec.answer,
    answerType: spec.answerType ?? 'numeric',
    choices: spec.choices,
    hint: spec.hint,
    explanation: spec.explanation,
    vocabDe: spec.vocabDe,
    fastThresholdMs: fastThreshold(spec.level, spec.thresholdMultiplier ?? 1),
    qType: spec.qType,
    steps: spec.steps,
    grid: spec.grid,
    crossmath: spec.crossmath,
  }
}

/**
 * Build a choice list from the correct answer plus plausible errors.
 * Distractors are deduplicated and never include the correct value twice.
 */
export function choicesFrom(
  correct: string | number,
  distractors: (string | number)[],
  rng: RNG,
  count = 4,
): string[] {
  const seen = new Set([String(correct)])
  const out: string[] = []
  for (const d of distractors) {
    const s = String(d)
    if (seen.has(s)) continue
    seen.add(s)
    out.push(s)
  }
  return rng.shuffle([String(correct), ...out.slice(0, count - 1)])
}

/** Two-option multiple choice, used by the no-fail levels of weak skills. */
export function twoChoice(correct: string | number, distractor: string | number, rng: RNG): string[] {
  return rng.shuffle([String(correct), String(distractor)])
}

/** Clamp a level into 1..10 so a stretch question at level 11 stays valid. */
export function lv(level: number): number {
  return Math.max(1, Math.min(10, Math.round(level)))
}

export const NAMES = ['Ben', 'Mia', 'Leo', 'Ana', 'Sam', 'Nora', 'Finn', 'Lena', 'Ravi', 'Iris']
export const NAMES_DE = NAMES

export const ITEMS = [
  { en: 'stickers', de: 'Sticker' },
  { en: 'marbles', de: 'Murmeln' },
  { en: 'cards', de: 'Karten' },
  { en: 'apples', de: 'Äpfel' },
  { en: 'coins', de: 'Münzen' },
  { en: 'books', de: 'Bücher' },
  { en: 'pencils', de: 'Stifte' },
]

/** Round a float to at most `dp` places without trailing zeros. */
export function round(n: number, dp = 2): number {
  return Number(n.toFixed(dp))
}
