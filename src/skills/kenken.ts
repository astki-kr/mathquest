import type { Question, RNG, Skill } from '../types'
import { flatten, generatePuzzle } from './kenkenGrid'
import { lv, mkQuestion } from './helpers'

export const ladder = [
  '3×3, addition only',
  '3×3, addition and subtraction',
  '3×3, with multiplication',
  '4×4, addition and subtraction',
  '4×4, with multiplication',
  '4×4, all four operations',
  '5×5, up to multiplication',
  '5×5, all four operations',
  '5×5, larger cages',
  '6×6, all four operations',
]

const OP_WORD_EN: Record<string, string> = { '+': 'add up to', '-': 'differ by', '×': 'multiply to', '÷': 'divide to' }

function describeCages(cages: { op: string }[]): string {
  const counts = cages.reduce<Record<string, number>>((acc, c) => {
    acc[c.op] = (acc[c.op] ?? 0) + 1
    return acc
  }, {})
  const parts: string[] = []
  if (counts['']) parts.push(`${counts['']} given`)
  for (const op of ['+', '-', '×', '÷']) if (counts[op]) parts.push(`${counts[op]} × "${op}"`)
  return parts.join(', ')
}

export function generate(level: number, rng: RNG): Question {
  const L = lv(level)
  const { grid, puzzle } = generatePuzzle(L, rng)
  const skillId = 'kenken'
  const size = puzzle.size

  const hint =
    'Start with any single-number cages — those cells are already solved. Then look for a cage ' +
    'that can only be made one way with the numbers still available for that row and column.'

  const explanation =
    `Every row and column uses each number from 1 to ${size} exactly once, like a mini Sudoku. ` +
    `Each cage's numbers must ${Object.entries(OP_WORD_EN)
      .filter(([op]) => puzzle.cages.some((c) => c.op === op))
      .map(([op, word]) => `${word} its target (${op})`)
      .join(', or ')} — a single-number cage is just that number. (${describeCages(puzzle.cages)}.)`

  return mkQuestion(
    {
      skillId,
      level: L,
      qType: `kenken_${size}x${size}`,
      // A grid takes real, sustained thought — nothing like a one-line sum —
      // so the threshold that governs promotion scales with the grid size.
      thresholdMultiplier: 2 + size / 2,
      prompt_en:
        `Fill the ${size}×${size} grid so every row and column contains each of the numbers 1 to ${size} ` +
        `exactly once. Each boxed group of cells must combine — using the operation shown — to its target number.`,
      prompt_de:
        `Fülle das ${size}×${size}-Gitter so aus, dass jede Zeile und Spalte jede Zahl von 1 bis ${size} ` +
        `genau einmal enthält. Die Zahlen in jedem Käfig müssen mit der gezeigten Rechenart die Zielzahl ergeben.`,
      answer: flatten(grid),
      answerType: 'grid',
      hint,
      explanation,
      grid: puzzle,
    },
    rng,
  )
}

export const skill: Skill = {
  id: 'kenken',
  name_en: 'KenKen',
  name_de: 'KenKen',
  // Not 'strength': a strength skill is what recovery mode and the Quick/Daily
  // opener-closer bias reach for as a FAST confidence win after a miss or two.
  // A grid puzzle is the opposite of fast, so it must never be reached for by
  // that logic — 'core' keeps it out of recovery and the strength bias while
  // still letting it appear in ordinary rotation.
  kind: 'core',
  // Excluded from Quick Session and Daily Challenge, whose whole design is a
  // tight time budget (5-7 minutes) — a 6x6 grid blows through that. Topic
  // Practice and Puzzle Mode both have the child choosing to spend real time
  // on it, so it stays available there.
  slow: true,
  ladder,
  generate,
}
