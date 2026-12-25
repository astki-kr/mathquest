import type { Question, RNG, Skill } from '../types'
import { makeRng, nextSeed } from '../lib/rng'
import { skill as arith_add_sub } from './arith_add_sub'
import { skill as arith_mul } from './arith_mul'
import { skill as arith_div } from './arith_div'
import { skill as number_sense } from './number_sense'
import { skill as estimation } from './estimation'
import { skill as fractions } from './fractions'
import { skill as percentages } from './percentages'
import { skill as exponents } from './exponents'
import { skill as statistics } from './statistics'
import { skill as series } from './series'
import { skill as word_problems } from './word_problems'
import { skill as deduction } from './deduction'
import { skill as kenken } from './kenken'

export const SKILLS: Skill[] = [
  arith_add_sub,
  arith_mul,
  arith_div,
  number_sense,
  estimation,
  fractions,
  percentages,
  exponents,
  statistics,
  series,
  word_problems,
  deduction,
  kenken,
]

export const SKILL_IDS = SKILLS.map((s) => s.id)

export const SKILL_BY_ID: Record<string, Skill> = Object.fromEntries(SKILLS.map((s) => [s.id, s]))

/** Confidence anchors — used to open sessions and to run recovery mode. */
export const STRENGTH_SKILLS = SKILLS.filter((s) => s.kind === 'strength').map((s) => s.id)
export const WEAK_SKILLS = SKILLS.filter((s) => s.kind === 'weak').map((s) => s.id)
export const GATED_SKILLS = SKILLS.filter((s) => s.gated).map((s) => s.id)
/**
 * The puzzle-style skills: number patterns, logic deduction, and grid logic.
 * Deduction is normally gated out of auto-composed sessions, but Puzzle Mode
 * is something a child chooses to open, the same way Topic Practice is — so
 * it is exempt here, same as there.
 */
export const PUZZLE_SKILLS = ['series', 'deduction', 'kenken']

export function getSkill(skillId: string): Skill {
  const s = SKILL_BY_ID[skillId]
  if (!s) throw new Error(`Unknown skill: ${skillId}`)
  return s
}

/**
 * Generate one question. `seed` is optional so tests can pin the output; the
 * app leaves it out and gets a fresh seed each time.
 */
export function generateQuestion(skillId: string, level: number, seed?: number): Question {
  const rng: RNG = makeRng(seed ?? nextSeed())
  return getSkill(skillId).generate(level, rng)
}
