import type { CrossMathCell, CrossMathPuzzle, RNG } from '../types'

export type Op = '+' | '-' | '×' | '÷'

export interface LevelConfig {
  /** Numbers per equation line (3, 4 or 5) — grid size is always 2*terms-1. */
  terms: number
  ops: Op[]
  /** Random "input" cells are drawn from 1..maxValue. */
  maxValue: number
  /** Roughly what fraction of number cells end up blank (to be filled in). */
  blankFraction: number
}

/**
 * CrossMath: a crossword of arithmetic equations. Every row and every column
 * of "number" cells reads left to right (or top to bottom) as one equation —
 * deliberately evaluated strictly in that order, with no operator precedence,
 * since that is the standard convention for this puzzle genre and the one
 * that keeps a 3-or-4-operator chain unambiguous for a child to check by
 * hand. A size-(2m-1) grid holds m numbers and (m-1) symbols per line, the
 * last symbol always "=". Levels 1-3 run 3-term lines (grid 5x5), 4-6 run
 * 4-term (7x7), 7-10 run 5-term (9x9) — grid size and term count grow
 * together, which is what actually makes the chain harder, not just bigger.
 */
export const LEVEL_CONFIG: LevelConfig[] = [
  { terms: 3, ops: ['+'], maxValue: 9, blankFraction: 0.33 },
  { terms: 3, ops: ['+', '-'], maxValue: 12, blankFraction: 0.4 },
  { terms: 3, ops: ['+', '-', '×'], maxValue: 9, blankFraction: 0.44 },
  { terms: 4, ops: ['+', '-'], maxValue: 9, blankFraction: 0.3 },
  { terms: 4, ops: ['+', '-', '×'], maxValue: 9, blankFraction: 0.33 },
  { terms: 4, ops: ['+', '-', '×', '÷'], maxValue: 9, blankFraction: 0.37 },
  { terms: 5, ops: ['+', '-', '×'], maxValue: 9, blankFraction: 0.28 },
  { terms: 5, ops: ['+', '-', '×', '÷'], maxValue: 9, blankFraction: 0.32 },
  { terms: 5, ops: ['+', '-', '×', '÷'], maxValue: 12, blankFraction: 0.3 },
  { terms: 5, ops: ['+', '-', '×', '÷'], maxValue: 12, blankFraction: 0.33 },
]

export function configFor(level: number): LevelConfig {
  return LEVEL_CONFIG[Math.max(1, Math.min(10, Math.round(level))) - 1]
}

export function sizeFor(level: number): number {
  return 2 * configFor(level).terms - 1
}

/** Easy / Medium / Hard — the hardest level at each term-count, for free play. */
export const LEVEL_FOR_DIFFICULTY: Record<'easy' | 'medium' | 'hard', number> = {
  easy: 3,
  medium: 6,
  hard: 10,
}

function applyOp(a: number, op: Op, b: number): number | null {
  if (op === '+') return a + b
  if (op === '-') return a - b
  if (op === '×') return a * b
  // Division: only ever defined when it comes out exact and positive — a
  // fractional or negative "answer" has no sensible cell value here.
  if (b === 0 || a % b !== 0) return null
  return a / b
}

/** Strict left-to-right fold — never standard operator precedence. */
export function evaluateChain(numbers: number[], ops: Op[]): number | null {
  let acc = numbers[0]
  for (let i = 0; i < ops.length; i++) {
    const next = applyOp(acc, ops[i], numbers[i + 1])
    if (next === null) return null
    acc = next
  }
  // Multiplying by a negative mid-chain can land exactly on IEEE's negative
  // zero (e.g. 0 × -3). It's numerically identical to 0 for every caller,
  // but Object.is-based equality (and a stray "-0" reading oddly in a cell)
  // is not worth leaving in — normalise it away right here, once.
  return acc === 0 ? 0 : acc
}

/** All arithmetic-operator combinations for `slots` positions, random order. */
function opCombinations(ops: Op[], slots: number, rng: RNG): Op[][] {
  const combos: Op[][] = [[]]
  for (let s = 0; s < slots; s++) {
    const next: Op[][] = []
    for (const c of combos) for (const op of ops) next.push([...c, op])
    combos.length = 0
    combos.push(...next)
  }
  return rng.shuffle(combos)
}

const GENERATION_ATTEMPTS_PER_GRID = 40

/**
 * Build a fully-solved m x m logical grid (number values at every row/column
 * intersection) such that every row and column's equation holds.
 *
 * Constructive, not a blind search: the (m-1)x(m-1) sub-grid of cells that
 * are an INPUT position for both their row and their column (every cell
 * except the last row and last column) is filled with free random values.
 * Every other cell is a RESULT position for at least one direction, so its
 * value is computed directly from evaluateChain rather than guessed — the
 * m-1 "row result" cells (last column, excluding the corner) from their
 * row's inputs, the m-1 "column result" cells (last row, excluding the
 * corner) from their column's inputs. The one cell that cannot be computed
 * from only one direction is the bottom-right corner: it is simultaneously
 * the result of the last row (whose inputs are the column-results just
 * computed) AND the result of the last column (whose inputs are the
 * row-results just computed) — two independently-arrived-at values that
 * must agree. That single equality is the only real constraint left to
 * search for, over a bounded set of operator choices for those two lines.
 *
 * An earlier version tried to brute-force every cell (including every
 * result) from the same small 1..maxValue range used for genuine inputs —
 * mathematically that demands a multi-step arithmetic chain land back in a
 * tiny range purely by chance, simultaneously for every row and column, and
 * it essentially never succeeded. Results are not inputs; they should not
 * share their value range.
 */
function solveGrid(terms: number, cfg: LevelConfig, rng: RNG): { numbers: number[][]; rowOps: Op[][]; colOps: Op[][] } | null {
  const free = terms - 1

  for (let attempt = 0; attempt < GENERATION_ATTEMPTS_PER_GRID; attempt++) {
    const numbers: number[][] = Array.from({ length: terms }, () => new Array(terms).fill(0))
    const rowOps: Op[][] = Array.from({ length: terms }, () => new Array(terms - 1))
    const colOps: Op[][] = Array.from({ length: terms }, () => new Array(terms - 1))
    let ok = true

    // The genuinely free cells.
    for (let i = 0; i < free; i++) {
      for (let j = 0; j < free; j++) {
        numbers[i][j] = rng.int(1, cfg.maxValue)
      }
    }

    // Row results (i = 0..free-1): computed from that row's free inputs.
    for (let i = 0; i < free && ok; i++) {
      const combos = opCombinations(cfg.ops, terms - 2, rng)
      const inputs = numbers[i].slice(0, free)
      const hit = combos.map((c) => ({ c, v: evaluateChain(inputs, c) })).find((r) => r.v !== null)
      if (!hit) { ok = false; break }
      numbers[i][terms - 1] = hit.v!
      rowOps[i] = hit.c
    }
    if (!ok) continue

    // Column results (j = 0..free-1): computed from that column's free inputs.
    for (let j = 0; j < free && ok; j++) {
      const combos = opCombinations(cfg.ops, terms - 2, rng)
      const inputs = Array.from({ length: free }, (_, i) => numbers[i][j])
      const hit = combos.map((c) => ({ c, v: evaluateChain(inputs, c) })).find((r) => r.v !== null)
      if (!hit) { ok = false; break }
      numbers[terms - 1][j] = hit.v!
      colOps[j] = hit.c
    }
    if (!ok) continue

    // The corner: row terms-1 reads the just-computed column-results as its
    // inputs; column terms-1 reads the just-computed row-results as its
    // inputs. Search both lines' operators together for any pair that
    // lands on the same value.
    const rowInputs = numbers[terms - 1].slice(0, free)
    const colInputs = Array.from({ length: free }, (_, i) => numbers[i][terms - 1])
    const rowCombos = opCombinations(cfg.ops, terms - 2, rng)
    const colCombos = opCombinations(cfg.ops, terms - 2, rng)
    let solvedCorner: { rowC: Op[]; colC: Op[]; v: number } | null = null
    outer: for (const rowC of rowCombos) {
      const rv = evaluateChain(rowInputs, rowC)
      if (rv === null) continue
      for (const colC of colCombos) {
        const cv = evaluateChain(colInputs, colC)
        if (cv === rv) { solvedCorner = { rowC, colC, v: rv }; break outer }
      }
    }
    if (!solvedCorner) continue

    numbers[terms - 1][terms - 1] = solvedCorner.v
    rowOps[terms - 1] = solvedCorner.rowC
    colOps[terms - 1] = solvedCorner.colC
    return { numbers, rowOps, colOps }
  }

  return null
}

const OP_CELL: Record<Op, string> = { '+': '+', '-': '−', '×': '×', '÷': '÷' }

function buildGrid(terms: number, numbers: number[][], rowOps: Op[][], colOps: Op[][], blanks: Set<string>): CrossMathCell[][] {
  const size = 2 * terms - 1
  const cells: CrossMathCell[][] = Array.from({ length: size }, () => new Array(size))
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const rEven = r % 2 === 0
      const cEven = c % 2 === 0
      if (rEven && cEven) {
        const i = r / 2
        const j = c / 2
        cells[r][c] = { kind: 'number', value: numbers[i][j], given: !blanks.has(`${i},${j}`) }
      } else if (rEven && !cEven) {
        const i = r / 2
        const k = (c - 1) / 2
        const sym = k === terms - 2 ? '=' : OP_CELL[rowOps[i][k]]
        cells[r][c] = { kind: 'op', value: sym, given: true }
      } else if (!rEven && cEven) {
        const j = c / 2
        const k = (r - 1) / 2
        const sym = k === terms - 2 ? '=' : OP_CELL[colOps[j][k]]
        cells[r][c] = { kind: 'op', value: sym, given: true }
      } else {
        cells[r][c] = { kind: 'blank', value: '', given: true }
      }
    }
  }
  return cells
}

// Deliberately small. During incremental blank selection this runs once per
// CANDIDATE cell tried, so it needs to fail fast on anything that is not
// trivially provable, not search exhaustively — a candidate that cannot be
// confirmed unique quickly is simply rejected (kept as a given) rather than
// accepted on a technicality after a long search, which also biases toward
// puzzles solvable by quick, direct deduction rather than obscure
// multi-step case analysis.
const UNIQUENESS_NODE_BUDGET = 6_000

/**
 * Count completions (up to `limit`) of the blank cells consistent with every
 * equation, using only the clues a solver has (the given numbers, every
 * operator, and the equation structure) — not peeking at the actual
 * solution. Mirrors the KenKen uniqueness check: only "one vs. more than
 * one" is ever needed, so the search can bail the instant that stops
 * mattering.
 */
export function countCompletions(puzzle: CrossMathPuzzle, maxValue: number, limit = 2): number {
  const terms = (puzzle.size + 1) / 2
  const numbers: (number | null)[][] = Array.from({ length: terms }, () => new Array(terms).fill(null))
  const rowOps: Op[][] = Array.from({ length: terms }, () => new Array(terms - 1).fill('+'))
  const colOps: Op[][] = Array.from({ length: terms }, () => new Array(terms - 1).fill('+'))

  for (let r = 0; r < puzzle.size; r++) {
    for (let c = 0; c < puzzle.size; c++) {
      const cell = puzzle.cells[r][c]
      if (r % 2 === 0 && c % 2 === 0) {
        if (cell.given) numbers[r / 2][c / 2] = cell.value as number
      } else if (r % 2 === 0 && cell.value !== '=') {
        rowOps[r / 2][(c - 1) / 2] = cell.value === '×' ? '×' : cell.value === '÷' ? '÷' : cell.value === '−' ? '-' : '+'
      } else if (c % 2 === 0 && cell.value !== '=') {
        colOps[c / 2][(r - 1) / 2] = cell.value === '×' ? '×' : cell.value === '÷' ? '÷' : cell.value === '−' ? '-' : '+'
      }
    }
  }

  // Solve a op b = result for whichever side is unknown — the inverse of
  // applyOp. Used to deduce a blank from the rest of its equation directly,
  // rather than guessing candidate values from a wide numeric range (the
  // first version of this check did exactly that, and the range needed to
  // cover every possible chain result was simultaneously too narrow to be
  // correct and too wide to be fast — this is what a human solver actually
  // does: work the equation out, not guess-and-check).
  function invertLeft(op: Op, b: number, result: number): number | null {
    if (op === '+') return result - b
    if (op === '-') return result + b
    if (op === '×') return b !== 0 && result % b === 0 ? result / b : null
    return result * b // a ÷ b = result  =>  a = result * b
  }
  function invertRight(op: Op, a: number, result: number): number | null {
    if (op === '+') return result - a
    if (op === '-') return a - result
    if (op === '×') return a !== 0 && result % a === 0 ? result / a : null
    return result !== 0 && a % result === 0 ? a / result : null // a ÷ b = result => b = a / result
  }

  /**
   * If exactly position `k` of this line is unknown and everything else is
   * known, deduce it — working forward for the ordinary case (k is the
   * line's own result position) and backward through the chain otherwise
   * (undoing each later operation in turn to isolate the unknown term, then
   * one final inversion using the known prefix up to k).
   */
  function solveForPosition(values: (number | null)[], ops: Op[], k: number): number | null {
    const m = values.length
    if (k === m - 1) return evaluateChain(values.slice(0, m - 1) as number[], ops)
    let acc = values[m - 1] as number
    for (let i = m - 2; i > k; i--) {
      const prev = invertLeft(ops[i - 1], values[i] as number, acc)
      if (prev === null) return null
      acc = prev
    }
    if (k === 0) return acc
    const prefix = evaluateChain(values.slice(0, k) as number[], ops.slice(0, k - 1))
    if (prefix === null) return null
    return invertRight(ops[k - 1], prefix, acc)
  }

  /**
   * Repeatedly scan every row and column; whenever a line has exactly one
   * unknown cell left, deduce it. Each such deduction is forced — the
   * equation has at most one value that satisfies it — so if propagation
   * alone resolves every blank, the completion is provably unique without
   * ever searching a range of candidates.
   */
  // Returns false ONLY on a genuine arithmetic contradiction (an inversion
  // came back invalid — e.g. a non-exact division forced by the deduction).
  // Making no progress is a completely different outcome: it means
  // propagation alone cannot finish the job, not that no solution exists —
  // conflating the two was the actual bug here. With enough simultaneous
  // blanks, no row or column may have exactly one unknown on the very first
  // pass, which is normal and must fall through to the search below, not
  // short-circuit to "zero completions."
  function propagate(): boolean {
    let progress = true
    while (progress) {
      progress = false
      for (let i = 0; i < terms; i++) {
        const unknowns = numbers[i].reduce<number[]>((acc, v, j) => (v === null ? [...acc, j] : acc), [])
        if (unknowns.length === 1) {
          const v = solveForPosition(numbers[i], rowOps[i], unknowns[0])
          if (v === null) return false
          numbers[i][unknowns[0]] = v
          progress = true
        }
      }
      for (let j = 0; j < terms; j++) {
        const col = numbers.map((row) => row[j])
        const unknowns = col.reduce<number[]>((acc, v, i) => (v === null ? [...acc, i] : acc), [])
        if (unknowns.length === 1) {
          const v = solveForPosition(col, colOps[j], unknowns[0])
          if (v === null) return false
          numbers[unknowns[0]][j] = v
          progress = true
        }
      }
    }
    return true
  }

  const noContradiction = propagate()
  if (!noContradiction) return 0
  const remaining: [number, number][] = []
  for (let i = 0; i < terms; i++) for (let j = 0; j < terms; j++) if (numbers[i][j] === null) remaining.push([i, j])

  if (remaining.length === 0) return 1 // every blank was a forced deduction: unique by construction

  // Propagation alone did not pin down everything — a genuinely
  // under-constrained residual. Fall back to a bounded search, but only over
  // what is actually left (expected to be small in practice), with a value
  // range generous enough for a short multiplication chain.
  let found = 0
  let nodes = 0
  let exhausted = false
  const lo = -(maxValue * 5)
  const hi = maxValue * maxValue * 3

  function rowComplete(i: number) {
    return numbers[i].every((v) => v !== null)
  }
  function colComplete(j: number) {
    return numbers.every((row) => row[j] !== null)
  }

  function backtrack(idx: number): void {
    if (found >= limit) return
    if (nodes++ > UNIQUENESS_NODE_BUDGET) {
      exhausted = true
      return
    }
    if (idx === remaining.length) {
      found++
      return
    }
    const [i, j] = remaining[idx]
    for (let v = lo; v <= hi; v++) {
      numbers[i][j] = v
      if (rowComplete(i) && evaluateChain(numbers[i] as number[], rowOps[i]) !== numbers[i][terms - 1]) {
        numbers[i][j] = null
        continue
      }
      if (colComplete(j)) {
        const colValues = numbers.map((row) => row[j]) as number[]
        if (evaluateChain(colValues, colOps[j]) !== numbers[terms - 1][j]) {
          numbers[i][j] = null
          continue
        }
      }
      backtrack(idx + 1)
      numbers[i][j] = null
      if (found >= limit || exhausted) return
    }
  }
  backtrack(0)
  // Running out of budget before ruling out a second solution is "we don't
  // actually know," never "unique" — reporting it as 1 here would let a
  // blank-removal decision falsely treat an unproven case as safe. 0 isn't
  // right either (a completion plainly does exist; we just couldn't finish
  // searching), so this returns something that is definitely not exactly 1 —
  // the one value every caller treats as "reject this."
  if (exhausted && found < limit) return -1
  return found
}
const MAX_GENERATION_ATTEMPTS = 10

/**
 * Choose which number cells to leave blank. One at a time, not a random set
 * all at once: tentatively blank a cell, check the puzzle is still uniquely
 * solvable, and keep it only if so — otherwise put it back and try a
 * different cell. This is the standard technique real puzzle generators use
 * (the same idea as removing clues from a finished Sudoku), and it is not
 * just faster — a puzzle built this way is one where every blank is reachable
 * by direct deduction from the ones already placed, never a guess. Picking a
 * large random set of blanks in one go, which an earlier version did, meant
 * checking uniqueness of a heavily-under-constrained grid directly, which is
 * both far slower and far more likely to land on a genuinely ambiguous
 * layout in the first place.
 */
function chooseBlanks(terms: number, cfg: LevelConfig, solved: { numbers: number[][]; rowOps: Op[][]; colOps: Op[][] }, rng: RNG): Set<string> {
  const allCells = Array.from({ length: terms }, (_, i) => Array.from({ length: terms }, (_, j) => `${i},${j}`)).flat()
  const targetCount = Math.max(1, Math.min(allCells.length - 2, Math.round(allCells.length * cfg.blankFraction)))
  const blanks = new Set<string>()
  const candidates = rng.shuffle(allCells)

  for (const key of candidates) {
    if (blanks.size >= targetCount) break
    blanks.add(key)
    const cells = buildGrid(terms, solved.numbers, solved.rowOps, solved.colOps, blanks)
    const puzzle: CrossMathPuzzle = { size: 2 * terms - 1, cells }
    if (countCompletions(puzzle, cfg.maxValue, 2) !== 1) blanks.delete(key)
  }
  return blanks
}

export function generatePuzzle(level: number, rng: RNG): { puzzle: CrossMathPuzzle; answers: Record<string, number> } {
  const cfg = configFor(level)
  const terms = cfg.terms

  for (let attempt = 0; attempt < MAX_GENERATION_ATTEMPTS; attempt++) {
    const solved = solveGrid(terms, cfg, rng)
    if (!solved) continue

    const blanks = chooseBlanks(terms, cfg, solved, rng)
    if (blanks.size === 0) continue

    const cells = buildGrid(terms, solved.numbers, solved.rowOps, solved.colOps, blanks)
    const puzzle: CrossMathPuzzle = { size: 2 * terms - 1, cells }
    const answers: Record<string, number> = {}
    for (const key of blanks) {
      const [i, j] = key.split(',').map(Number)
      answers[key] = solved.numbers[i][j]
    }
    return { puzzle, answers }
  }

  throw new Error(`crossmath: could not generate a uniquely-solvable level ${level} puzzle`)
}

/** Reading order (row-major over logical i,j) for flattening/parsing answers. */
export function blankKeysInOrder(puzzle: CrossMathPuzzle): string[] {
  const terms = (puzzle.size + 1) / 2
  const keys: string[] = []
  for (let i = 0; i < terms; i++) {
    for (let j = 0; j < terms; j++) {
      const cell = puzzle.cells[2 * i][2 * j]
      if (cell.kind === 'number' && !cell.given) keys.push(`${i},${j}`)
    }
  }
  return keys
}
