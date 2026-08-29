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

      for (let level = 1; level <= 10; level++) {
        it(`level ${level} produces valid questions`, () => {
          for (let seed = 0; seed < 60; seed++) {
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
