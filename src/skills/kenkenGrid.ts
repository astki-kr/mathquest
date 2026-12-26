import type { KenKenCage, KenKenPuzzle, RNG } from '../types'

export type Op = '+' | '-' | '×' | '÷' | ''

export interface LevelConfig {
  size: number
  maxCageSize: number
  ops: Op[]
  givenChance: number
}

/**
 * Grid size and cage shape by level. Subtraction and division stay exactly
 * two cells per cage throughout — that's a KenKen convention, not a choice:
 * neither operation has an unambiguous value for three-or-more cells.
 */
export const LEVEL_CONFIG: LevelConfig[] = [
  // Floor raised to 4x4 (a 3x3 was too easy for this learner) — six levels
  // now share that grid size, ramping through cage size and operations before
  // the grid itself grows, so the extra floor room is not wasted repetition.
  { size: 4, maxCageSize: 2, ops: ['+'], givenChance: 0.3 },
  { size: 4, maxCageSize: 2, ops: ['+', '-'], givenChance: 0.22 },
  { size: 4, maxCageSize: 2, ops: ['+', '-', '×'], givenChance: 0.15 },
  { size: 4, maxCageSize: 3, ops: ['+', '-', '×'], givenChance: 0.1 },
  { size: 4, maxCageSize: 3, ops: ['+', '-', '×', '÷'], givenChance: 0.07 },
  { size: 4, maxCageSize: 3, ops: ['+', '-', '×', '÷'], givenChance: 0.04 },
  { size: 5, maxCageSize: 3, ops: ['+', '-', '×'], givenChance: 0.08 },
  { size: 5, maxCageSize: 3, ops: ['+', '-', '×', '÷'], givenChance: 0.05 },
  { size: 5, maxCageSize: 4, ops: ['+', '-', '×', '÷'], givenChance: 0.03 },
  { size: 6, maxCageSize: 4, ops: ['+', '-', '×', '÷'], givenChance: 0.03 },
]

export function configFor(level: number): LevelConfig {
  return LEVEL_CONFIG[Math.max(1, Math.min(10, Math.round(level))) - 1]
}

/**
 * For a free-play size choice ("give me a 5x5"), rather than the adaptive
 * engine's own level pacing: the hardest level at that grid size, so picking
 * a size gets its fullest version (every operation, fewest free givens) —
 * the gentler variants at that size already exist within the normal ladder.
 */
export const LEVEL_FOR_SIZE: Record<number, number> = { 4: 6, 5: 9, 6: 10 }

export function sizesAvailable(): number[] {
  return [...new Set(LEVEL_CONFIG.map((c) => c.size))]
}

/**
 * A valid filled grid, built directly rather than searched for: a cyclic
 * Latin square is valid by construction, and permuting its rows, columns and
 * symbols preserves that — so generation needs no backtracking at all.
 */
export function randomLatinSquare(size: number, rng: RNG): number[][] {
  const base: number[][] = Array.from({ length: size }, (_, r) =>
    Array.from({ length: size }, (_, c) => ((r + c) % size) + 1),
  )
  const rowOrder = rng.shuffle(Array.from({ length: size }, (_, i) => i))
  const colOrder = rng.shuffle(Array.from({ length: size }, (_, i) => i))
  const symbolMap = rng.shuffle(Array.from({ length: size }, (_, i) => i + 1))

  return rowOrder.map((r) => colOrder.map((c) => symbolMap[base[r][c] - 1]))
}

function neighbors(r: number, c: number, size: number): [number, number][] {
  const out: [number, number][] = []
  if (r > 0) out.push([r - 1, c])
  if (r < size - 1) out.push([r + 1, c])
  if (c > 0) out.push([r, c - 1])
  if (c < size - 1) out.push([r, c + 1])
  return out
}

/**
 * Partition the grid into edge-connected cages by randomized growth: start a
 * cage at an unvisited cell and keep absorbing a random unvisited neighbour
 * until it hits its target size (or runs out of room). Cage borders are what
 * the puzzle actually looks like, so connectivity matters for rendering, not
 * just mathematically.
 */
export function partitionCages(size: number, cfg: LevelConfig, rng: RNG): [number, number][][] {
  const visited = Array.from({ length: size }, () => new Array(size).fill(false))
  const cages: [number, number][][] = []
  const order = rng.shuffle(
    Array.from({ length: size * size }, (_, i) => [Math.floor(i / size), i % size] as [number, number]),
  )

  for (const [r, c] of order) {
    if (visited[r][c]) continue
    const cage: [number, number][] = [[r, c]]
    visited[r][c] = true
    const targetSize = rng.bool(cfg.givenChance) ? 1 : rng.int(2, cfg.maxCageSize)

    while (cage.length < targetSize) {
      const candidates = cage
        .flatMap(([cr, cc]) => neighbors(cr, cc, size))
        .filter(([nr, nc]) => !visited[nr][nc])
      // Dedupe — the same free neighbour can be reachable from two cage cells.
      const seen = new Set(candidates.map(([nr, nc]) => `${nr},${nc}`))
      const unique = [...seen].map((k) => k.split(',').map(Number) as [number, number])
      if (unique.length === 0) break
      const [nr, nc] = rng.pick(unique)
      visited[nr][nc] = true
      cage.push([nr, nc])
    }
    cages.push(cage)
  }
  return cages
}

/** The clue for one cage, computed from the actual solved values in it. */
export function clueFor(cells: [number, number][], grid: number[][], allowedOps: Op[], rng: RNG): { op: Op; target: number } {
  const values = cells.map(([r, c]) => grid[r][c])

  if (values.length === 1) return { op: '', target: values[0] }

  if (values.length >= 3) {
    const ops = allowedOps.filter((o): o is '+' | '×' => o === '+' || o === '×')
    const op = ops.length ? rng.pick(ops) : '+'
    const target = op === '+' ? values.reduce((a, b) => a + b, 0) : values.reduce((a, b) => a * b, 1)
    return { op, target }
  }

  // Exactly two cells.
  const [a, b] = values
  const candidates: { op: Op; target: number }[] = []
  if (allowedOps.includes('+')) candidates.push({ op: '+', target: a + b })
  if (allowedOps.includes('×')) candidates.push({ op: '×', target: a * b })
  if (allowedOps.includes('-') && a !== b) candidates.push({ op: '-', target: Math.abs(a - b) })
  if (allowedOps.includes('÷')) {
    const [lo, hi] = a < b ? [a, b] : [b, a]
    if (lo !== 0 && hi % lo === 0) candidates.push({ op: '÷', target: hi / lo })
  }
  // a === b with only '-'/'÷' requested falls through to here; '+' always
  // qualifies, so candidates is never empty in practice, but guard anyway.
  return candidates.length ? rng.pick(candidates) : { op: '+', target: a + b }
}

export function buildCages(grid: number[][], cfg: LevelConfig, rng: RNG): KenKenCage[] {
  const groups = partitionCages(cfg.size, cfg, rng)
  return groups.map((cells) => {
    const { op, target } = clueFor(cells, grid, cfg.ops, rng)
    return { cells, op, target }
  })
}

/** Row-major, no separators — digits 1-9 only, so this is always unambiguous. */
export function flatten(grid: number[][]): string {
  return grid.map((row) => row.join('')).join('')
}

const SOLVER_NODE_BUDGET = 60_000

/**
 * Count solutions up to `limit`, stopping as soon as that many are found.
 * Only "exactly 1" vs. "more than 1" is ever needed, so the search can bail
 * the instant it stops mattering. Row/column constraints prune on the way
 * down; cage constraints are checked as soon as a cage is fully filled.
 */
export function countSolutions(size: number, cages: KenKenCage[], limit = 2): number {
  const cageOf = new Map<string, KenKenCage>()
  for (const cage of cages) for (const [r, c] of cage.cells) cageOf.set(`${r},${c}`, cage)

  const grid: number[][] = Array.from({ length: size }, () => new Array(size).fill(0))
  let found = 0
  let nodes = 0

  function cageSatisfied(cage: KenKenCage): boolean | null {
    const values = cage.cells.map(([r, c]) => grid[r][c])
    if (values.some((v) => v === 0)) return null // not fully filled yet
    if (cage.op === '') return values[0] === cage.target
    if (cage.op === '+') return values.reduce((a, b) => a + b, 0) === cage.target
    if (cage.op === '×') return values.reduce((a, b) => a * b, 1) === cage.target
    if (cage.op === '-') return Math.abs(values[0] - values[1]) === cage.target
    const [a, b] = values
    const [lo, hi] = a < b ? [a, b] : [b, a]
    return lo !== 0 && hi % lo === 0 && hi / lo === cage.target
  }

  function cellOk(r: number, c: number): boolean {
    for (let k = 0; k < size; k++) {
      if (k !== c && grid[r][k] === grid[r][c]) return false
      if (k !== r && grid[k][c] === grid[r][c]) return false
    }
    const cage = cageOf.get(`${r},${c}`)
    if (cage && cage.cells.every(([cr, cc]) => grid[cr][cc] !== 0)) {
      return cageSatisfied(cage) === true
    }
    return true
  }

  function backtrack(index: number): void {
    if (found >= limit || nodes > SOLVER_NODE_BUDGET) return
    nodes++
    if (index === size * size) {
      found++
      return
    }
    const r = Math.floor(index / size)
    const c = index % size
    for (let v = 1; v <= size; v++) {
      grid[r][c] = v
      if (cellOk(r, c)) backtrack(index + 1)
      grid[r][c] = 0
      if (found >= limit || nodes > SOLVER_NODE_BUDGET) return
    }
  }

  backtrack(0)
  return found
}

const MAX_GENERATION_ATTEMPTS = 15

/**
 * Build a puzzle with (as far as a bounded search can tell) exactly one
 * solution. Pure in (level, rng): every retry draws from the same seeded rng,
 * so the result is reproducible and the attempt count is itself deterministic.
 * If the budget runs out before a uniquely-solvable layout turns up, the last
 * attempt is accepted anyway — a bounded worst case matters more here than a
 * guarantee that will not be found in time regardless.
 */
export function generatePuzzle(level: number, rng: RNG): { grid: number[][]; puzzle: KenKenPuzzle } {
  const cfg = configFor(level)
  let last: { grid: number[][]; puzzle: KenKenPuzzle } | null = null

  for (let attempt = 0; attempt < MAX_GENERATION_ATTEMPTS; attempt++) {
    const grid = randomLatinSquare(cfg.size, rng)
    const cages = buildCages(grid, cfg, rng)
    const puzzle: KenKenPuzzle = { size: cfg.size, cages }
    last = { grid, puzzle }
    if (countSolutions(cfg.size, cages, 2) === 1) return last
  }
  return last!
}
