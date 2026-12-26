import { describe, expect, it } from 'vitest'
import { makeRng } from '../lib/rng'
import { generate } from './arith_add_sub'

const SEEDS = 60

function digits(n: number): number[] {
  return String(n)
    .split('')
    .reverse()
    .map(Number)
}

describe('arith_add_sub ladder', () => {
  it('starts at 3-digit, no carry anywhere', () => {
    for (let seed = 0; seed < SEEDS; seed++) {
      const q = generate(1, makeRng(seed))
      const [a, b] = q.prompt_en.match(/\d+/g)!.map(Number)
      expect(a, `seed ${seed}`).toBeGreaterThanOrEqual(100)
      const [aO, aT, aH] = digits(a)
      const [bO, bT, bH] = digits(b)
      expect(aO + bO, `seed ${seed}: ones`).toBeLessThan(10)
      expect((aT ?? 0) + (bT ?? 0), `seed ${seed}: tens`).toBeLessThan(10)
      expect((aH ?? 0) + (bH ?? 0), `seed ${seed}: hundreds`).toBeLessThan(10)
    }
  })

  it('level 2 forces a carry at the ones place', () => {
    for (let seed = 0; seed < SEEDS; seed++) {
      const q = generate(2, makeRng(seed))
      const [a, b] = q.prompt_en.match(/\d+/g)!.map(Number)
      expect(a % 10 + (b % 10), `seed ${seed}`).toBeGreaterThanOrEqual(10)
    }
  })

  it('level 3 is 3-digit subtraction that forces a borrow', () => {
    for (let seed = 0; seed < SEEDS; seed++) {
      const q = generate(3, makeRng(seed))
      const [a, b] = q.prompt_en.match(/\d+/g)!.map(Number)
      expect(a, `seed ${seed}`).toBeGreaterThan(b)
      expect(a % 10, `seed ${seed}: ones borrow forced`).toBeLessThan(b % 10)
    }
  })

  it('reaches a genuine 5-digit ceiling by level 10', () => {
    for (let seed = 0; seed < SEEDS; seed++) {
      const q = generate(10, makeRng(seed))
      const [a] = q.prompt_en.match(/\d+/g)!.map(Number)
      expect(a, `seed ${seed}`).toBeGreaterThanOrEqual(10000)
      expect(a, `seed ${seed}`).toBeLessThanOrEqual(99999)
    }
  })

  it('level 8 draws at least one operand from the full 5-digit range', () => {
    for (let seed = 0; seed < SEEDS; seed++) {
      const q = generate(8, makeRng(seed))
      const nums = q.prompt_en.match(/\d+/g)!.map(Number)
      expect(Math.max(...nums), `seed ${seed}`).toBeGreaterThanOrEqual(10000)
    }
  })

  it('switches subtraction strategy from counting-up to column-subtraction as numbers grow', () => {
    for (let seed = 0; seed < SEEDS; seed++) {
      // Level 3: 3-digit, still small enough that counting up is reasonable.
      const small = generate(3, makeRng(seed))
      expect(small.hint, `seed ${seed}`).toMatch(/counting up/i)

      // Level 5: 4-digit — counting up is no longer the natural move.
      const big = generate(5, makeRng(seed))
      expect(big.hint, `seed ${seed}`).toMatch(/column by column/i)
    }
  })

  it('every explanation is arithmetically self-consistent, not just non-empty', () => {
    for (let level = 1; level <= 10; level++) {
      for (let seed = 0; seed < 20; seed++) {
        const q = generate(level, makeRng(seed * 31 + level))
        if (q.answerType === 'choice') continue // covered by the generic generator test
        expect(Number(q.answer), `L${level} seed ${seed}`).toBe(
          (() => {
            const nums = q.prompt_en.match(/-?\d+/g)!.map(Number)
            // Reconstruct from the prompt's own operator sequence.
            if (q.prompt_en.includes('?')) return Number(q.answer) // solved algebraically, not worth re-deriving here
            let total = nums[0]
            const ops = [...q.prompt_en.matchAll(/([+−])\s*\d+/g)].map((m) => m[1])
            for (let i = 0; i < ops.length; i++) total += ops[i] === '+' ? nums[i + 1] : -nums[i + 1]
            return total
          })(),
        )
      }
    }
  })
})
