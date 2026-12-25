import { describe, expect, it } from 'vitest'
import type { KenKenCage } from '../types'
import { makeRng } from '../lib/rng'
import {
  LEVEL_CONFIG,
  clueFor,
  configFor,
  countSolutions,
  flatten,
  generatePuzzle,
  partitionCages,
  randomLatinSquare,
} from './kenkenGrid'

function isLatinSquare(grid: number[][]): boolean {
  const size = grid.length
  for (let i = 0; i < size; i++) {
    const row = new Set(grid[i])
    const col = new Set(grid.map((r) => r[i]))
    if (row.size !== size || col.size !== size) return false
    for (const v of grid[i]) if (v < 1 || v > size) return false
  }
  return true
}

describe('randomLatinSquare', () => {
  it('produces a valid Latin square at every size this app uses', () => {
    for (const size of [3, 4, 5, 6]) {
      for (let seed = 0; seed < 30; seed++) {
        const grid = randomLatinSquare(size, makeRng(seed * 97 + size))
        expect(isLatinSquare(grid), `size ${size} seed ${seed}`).toBe(true)
      }
    }
  })

  it('is deterministic for a given seed', () => {
    const a = randomLatinSquare(5, makeRng(42))
    const b = randomLatinSquare(5, makeRng(42))
    expect(a).toEqual(b)
  })
})

describe('partitionCages', () => {
  it('covers every cell exactly once, in edge-connected groups', () => {
    for (const cfg of LEVEL_CONFIG) {
      for (let seed = 0; seed < 15; seed++) {
        const cages = partitionCages(cfg.size, cfg, makeRng(seed * 131 + cfg.size))
        const seen = new Set<string>()
        for (const cage of cages) {
          expect(cage.length).toBeGreaterThanOrEqual(1)
          expect(cage.length).toBeLessThanOrEqual(cfg.maxCageSize)
          for (const [r, c] of cage) {
            const key = `${r},${c}`
            expect(seen.has(key), `cell ${key} covered twice`).toBe(false)
            seen.add(key)
          }
          if (cage.length > 1) {
            // Edge-connected: every cell in the cage must be reachable from
            // the first without leaving the cage.
            const inCage = new Set(cage.map(([r, c]) => `${r},${c}`))
            const reached = new Set([`${cage[0][0]},${cage[0][1]}`])
            const queue = [cage[0]]
            while (queue.length) {
              const [r, c] = queue.pop()!
              for (const [nr, nc] of [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]] as [number, number][]) {
                const key = `${nr},${nc}`
                if (inCage.has(key) && !reached.has(key)) {
                  reached.add(key)
                  queue.push([nr, nc])
                }
              }
            }
            expect(reached.size, `cage ${JSON.stringify(cage)} is not connected`).toBe(cage.length)
          }
        }
        expect(seen.size).toBe(cfg.size * cfg.size)
      }
    }
  })
})

describe('clueFor', () => {
  it('only ever proposes an operation it was allowed to use', () => {
    const grid = [
      [1, 2, 3],
      [2, 3, 1],
      [3, 1, 2],
    ]
    for (const ops of [['+'], ['+', '-'], ['+', '-', '×'], ['+', '-', '×', '÷']] as const) {
      for (let seed = 0; seed < 40; seed++) {
        const clue = clueFor([[0, 0], [0, 1]], grid, [...ops], makeRng(seed))
        expect(ops).toContain(clue.op)
      }
    }
  })

  it('never emits a division clue when the values do not divide evenly', () => {
    const grid = [[2, 3]]
    for (let seed = 0; seed < 40; seed++) {
      const clue = clueFor([[0, 0], [0, 1]], grid, ['÷'], makeRng(seed))
      // ÷ was requested but 2/3 is not whole, so it must have fallen back.
      expect(clue.op).not.toBe('÷')
    }
  })

  it('computes a correct target for every operation', () => {
    const grid = [[6, 2]]
    expect(clueFor([[0, 0], [0, 1]], grid, ['+'], makeRng(1))).toEqual({ op: '+', target: 8 })
    expect(clueFor([[0, 0], [0, 1]], grid, ['×'], makeRng(1))).toEqual({ op: '×', target: 12 })
    expect(clueFor([[0, 0], [0, 1]], grid, ['-'], makeRng(1))).toEqual({ op: '-', target: 4 })
    expect(clueFor([[0, 0], [0, 1]], grid, ['÷'], makeRng(1))).toEqual({ op: '÷', target: 3 })
  })

  it('sums or multiplies a 3-or-more cell cage, never subtracts or divides it', () => {
    const grid = [[2, 3, 4]]
    for (let seed = 0; seed < 20; seed++) {
      const clue = clueFor([[0, 0], [0, 1], [0, 2]], grid, ['+', '-', '×', '÷'], makeRng(seed))
      expect(['+', '×']).toContain(clue.op)
      expect(clue.target).toBe(clue.op === '+' ? 9 : 24)
    }
  })

  it('marks a single-cell cage as a given, with no operation', () => {
    const grid = [[5]]
    expect(clueFor([[0, 0]], grid, ['+'], makeRng(1))).toEqual({ op: '', target: 5 })
  })
})

describe('countSolutions', () => {
  it('finds exactly one solution for a fully-constrained 3x3', () => {
    // Every row given outright: only one grid fits.
    const given = (r: number, c: number, v: number): KenKenCage => ({ cells: [[r, c]], op: '', target: v })
    const cages: KenKenCage[] = [
      given(0, 0, 1), given(0, 1, 2), given(0, 2, 3),
      given(1, 0, 2), given(1, 1, 3), given(1, 2, 1),
      given(2, 0, 3), given(2, 1, 1), given(2, 2, 2),
    ]
    expect(countSolutions(3, cages, 2)).toBe(1)
  })

  it('finds more than one solution for an under-constrained grid', () => {
    // No clues at all beyond the Latin-square rule — many grids satisfy it.
    expect(countSolutions(3, [], 2)).toBe(2)
  })

  it('finds zero solutions for a contradictory puzzle', () => {
    const cages: KenKenCage[] = [
      { cells: [[0, 0]], op: '', target: 1 },
      { cells: [[0, 1]], op: '', target: 1 }, // same row, same value: impossible
    ]
    expect(countSolutions(3, cages, 2)).toBe(0)
  })
})

describe('generatePuzzle end to end', () => {
  it('produces a puzzle whose own solution satisfies every cage', () => {
    for (let level = 1; level <= 10; level++) {
      for (let seed = 0; seed < 8; seed++) {
        const { grid, puzzle } = generatePuzzle(level, makeRng(seed * 211 + level))
        expect(isLatinSquare(grid), `level ${level} seed ${seed}`).toBe(true)
        expect(puzzle.size).toBe(configFor(level).size)

        const covered = new Set<string>()
        for (const cage of puzzle.cages) {
          for (const [r, c] of cage.cells) covered.add(`${r},${c}`)
          const values = cage.cells.map(([r, c]) => grid[r][c])
          const actual =
            cage.op === ''
              ? values[0]
              : cage.op === '+'
                ? values.reduce((a, b) => a + b, 0)
                : cage.op === '×'
                  ? values.reduce((a, b) => a * b, 1)
                  : cage.op === '-'
                    ? Math.abs(values[0] - values[1])
                    : Math.max(...values) / Math.min(...values)
          expect(actual, `level ${level} seed ${seed} cage ${JSON.stringify(cage)}`).toBe(cage.target)
        }
        expect(covered.size).toBe(puzzle.size * puzzle.size)
      }
    }
  })

  it('is deterministic for a given seed', () => {
    const a = generatePuzzle(6, makeRng(777))
    const b = generatePuzzle(6, makeRng(777))
    expect(a).toEqual(b)
  })

  it('flattens to a solution string of the right length with no zeros', () => {
    const { grid, puzzle } = generatePuzzle(10, makeRng(5))
    const flat = flatten(grid)
    expect(flat).toHaveLength(puzzle.size * puzzle.size)
    expect(flat).not.toMatch(/0/)
  })
})
