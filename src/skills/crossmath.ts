import type { Question, RNG, Skill } from '../types'
import { blankKeysInOrder, generatePuzzle } from './crossmathGrid'
import { lv, mkQuestion } from './helpers'

export const ladder = [
  '3-number lines, addition only (5×5)',
  '3-number lines, addition and subtraction',
  '3-number lines, with multiplication',
  '4-number lines, addition and subtraction (7×7)',
  '4-number lines, with multiplication',
  '4-number lines, all four operations',
  '5-number lines, with multiplication (9×9)',
  '5-number lines, all four operations',
  '5-number lines, bigger numbers',
  '5-number lines, bigger numbers, fewer givens',
]

export function generate(level: number, rng: RNG): Question {
  const L = lv(level)
  const { puzzle, answers } = generatePuzzle(L, rng)
  const size = puzzle.size
  const skillId = 'crossmath'

  const order = blankKeysInOrder(puzzle)
  const answer = order.map((key) => answers[key]).join(',')

  const hint =
    "Work each equation strictly left to right — no order of operations here. Start with any line " +
    'that only has one blank; the rest are already given.'

  const explanation =
    'Every row and every column reads as one equation, left to right, in the order the numbers and ' +
    'signs appear — never the usual "multiply first" rules. Fill in a blank by working out what the ' +
    'rest of its row or column forces it to be.'

  return mkQuestion(
    {
      skillId,
      level: L,
      qType: `crossmath_${size}x${size}`,
      // A crossword grid takes sustained, deliberate thought, same reasoning
      // as KenKen's scaling — bigger grid, more time before a correct answer
      // counts as "fast".
      thresholdMultiplier: 2 + size / 4,
      prompt_en:
        `Fill in the missing numbers so every row and column works as an equation, read strictly ` +
        `left to right (no order of operations).`,
      prompt_de:
        `Fülle die fehlenden Zahlen so aus, dass jede Zeile und Spalte als Gleichung aufgeht — streng ` +
        `von links nach rechts gelesen (keine Punkt-vor-Strich-Regel).`,
      answer,
      answerType: 'crossmath',
      hint,
      explanation,
      crossmath: puzzle,
    },
    rng,
  )
}

export const skill: Skill = {
  id: 'crossmath',
  name_en: 'CrossMath',
  name_de: 'CrossMath',
  // Same reasoning as KenKen: a puzzle this deliberate is never a fast
  // confidence win, so it must stay out of recovery mode and the
  // strength-skill opener/closer bias while still appearing in ordinary
  // Topic Practice rotation.
  kind: 'core',
  // Excluded from Quick Session and Daily Challenge's tight time budget,
  // same as KenKen — a 9x9 crossword of equations does not fit a 5-7 minute
  // session.
  slow: true,
  ladder,
  generate,
}
