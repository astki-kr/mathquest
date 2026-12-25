import { describe, expect, it } from 'vitest'
import { SKILLS, generateQuestion } from './index'
import { makeRng } from '../lib/rng'
import { answersMatch } from '../lib/util'
import { MAX_NEW_TERMS_PER_DAY, VOCAB_BY_DE } from '../i18n/vocab'

// Every generator, every level, many seeds. This is the safety net that stops
// a bad ladder rung reaching them as an unanswerable or wrong question.
describe('generators', () => {
  for (const skill of SKILLS) {
    describe(skill.id, () => {
      it('has a 10-rung ladder', () => {
        expect(skill.ladder).toHaveLength(10)
      })

      // KenKen puzzles cost real solver time; a smaller sample is still
      // plenty to catch a wiring bug, and keeps the suite fast.
      const seedCount = skill.id === 'kenken' ? 15 : 60

      for (let level = 1; level <= 10; level++) {
        it(`level ${level} produces valid questions`, () => {
          for (let seed = 0; seed < seedCount; seed++) {
            const q = skill.generate(level, makeRng(seed * 7919 + level))
            const where = `${skill.id} L${level} seed ${seed} (${q.qType})`

            expect(q.skillId, where).toBe(skill.id)
            expect(q.level, where).toBe(level)
            expect(q.prompt_en.length, where).toBeGreaterThan(4)
            expect(q.prompt_de.length, where).toBeGreaterThan(4)
            expect(q.explanation.length, where).toBeGreaterThan(4)
            expect(q.qType, where).toBeTruthy()
            expect(q.fastThresholdMs, where).toBeGreaterThan(1000)

            // No placeholder leakage into anything they will read.
            for (const text of [q.prompt_en, q.prompt_de, q.explanation, q.hint ?? '']) {
              expect(text, where).not.toMatch(/undefined|NaN|\[object/)
            }

            // The answer must be a real, finite value.
            if (typeof q.answer === 'number') {
              expect(Number.isFinite(q.answer), where).toBe(true)
            } else {
              expect(String(q.answer).length, where).toBeGreaterThan(0)
              expect(String(q.answer), where).not.toMatch(/undefined|NaN/)
            }

            // A question may introduce at most the daily new-term budget,
            // otherwise it could never be served in German at all.
            expect((q.vocabDe ?? []).length, where).toBeLessThanOrEqual(MAX_NEW_TERMS_PER_DAY)
            for (const term of q.vocabDe ?? []) {
              expect(VOCAB_BY_DE[term], `${where} unknown German term ${term}`).toBeDefined()
            }

            // Multiple choice must contain the answer exactly once and offer
            // at least two options.
            if (q.answerType === 'choice') {
              expect(q.choices, where).toBeDefined()
              expect(q.choices!.length, where).toBeGreaterThanOrEqual(2)
              const hits = q.choices!.filter((c) => answersMatch(c, q.answer))
              expect(hits.length, `${where} choices=${q.choices!.join('|')} answer=${q.answer}`).toBe(1)
            }

            // A grid question's answer must reconstruct into a solution that
            // actually satisfies the puzzle it was generated with — this is
            // the end-to-end wiring check; the grid math itself is proven
            // exhaustively in kenkenGrid.test.ts.
            if (q.answerType === 'grid') {
              expect(q.grid, where).toBeDefined()
              const size = q.grid!.size
              const flat = String(q.answer)
              expect(flat, where).toHaveLength(size * size)
              const solved: number[][] = Array.from({ length: size }, (_, r) =>
                Array.from({ length: size }, (_, c) => Number(flat[r * size + c])),
              )
              for (const row of solved) expect(new Set(row).size, where).toBe(size)
              for (let c = 0; c < size; c++) {
                expect(new Set(solved.map((row) => row[c])).size, where).toBe(size)
              }
              for (const cage of q.grid!.cages) {
                const values = cage.cells.map(([r, c]) => solved[r][c])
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
                expect(actual, `${where} cage ${JSON.stringify(cage)}`).toBe(cage.target)
              }
            }
          }
        })
      }
    })
  }

  it('is deterministic for a given seed', () => {
    for (const skill of SKILLS) {
      const a = skill.generate(5, makeRng(12345))
      const b = skill.generate(5, makeRng(12345))
      expect({ ...a, id: '' }).toEqual({ ...b, id: '' })
    }
  })

  it('clamps out-of-range levels instead of throwing', () => {
    for (const skill of SKILLS) {
      expect(() => skill.generate(11, makeRng(1))).not.toThrow()
      expect(() => skill.generate(0, makeRng(1))).not.toThrow()
      expect(generateQuestion(skill.id, 11).level).toBe(10)
    }
  })
})
