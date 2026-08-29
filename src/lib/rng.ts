import type { RNG } from '../types'

/**
 * mulberry32 — small, fast, and deterministic. Generators are pure functions
 * of (level, seed), so every question in a test can be reproduced exactly.
 */
export function makeRng(seed: number): RNG {
  let s = seed >>> 0
  const next = () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }

  const rng: RNG = {
    next,
    int: (min, max) => min + Math.floor(next() * (max - min + 1)),
    pick: (items) => items[Math.floor(next() * items.length)],
    sample: (items, n) => rng.shuffle(items).slice(0, Math.min(n, items.length)),
    shuffle: (items) => {
      const out = items.slice()
      for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1))
        ;[out[i], out[j]] = [out[j], out[i]]
      }
      return out
    },
    bool: (p = 0.5) => next() < p,
  }
  return rng
}

/** Free-function form, matching the shape used in the spec's sample generators. */
export function pick<T>(rng: RNG, items: readonly T[]): T {
  return rng.pick(items)
}

/**
 * Seed source for question instances. It is deliberately seedable: the variant
 * a generator picks decides the question's qType, qType drives the spaced
 * -repetition queue, and the queue decides what gets served next. Left on the
 * clock, that makes a whole simulated run irreproducible — so a simulation
 * failure could not be replayed.
 */
let idState = (Date.now() ^ 0x9e3779b9) >>> 0

export function seedQuestionIds(seed: number): void {
  idState = seed >>> 0
}

/** Unique per question instance; not part of the pure generator output. */
export function nextSeed(): number {
  idState = (idState + 0x6d2b79f5) >>> 0
  let t = idState
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return (t ^ (t >>> 14)) >>> 0
}
