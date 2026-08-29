import { describe, expect, it } from 'vitest'
import { initialSkillState } from './adaptive'
import { SAME_SESSION_GAP, advanceReview, dueReviews, reviewLevel, scheduleReview } from './srs'
import { DAY } from '../lib/util'

const now = 1_800_000_000_000

describe('spaced repetition', () => {
  it('queues a missed question for later in the same session', () => {
    const q = scheduleReview([], 'reverse_percent', 6, 2, now)
    expect(q[0].stage).toBe(0)
    expect(q[0].dueAfterQuestions).toBe(2 + SAME_SESSION_GAP)

    const state = { ...initialSkillState('percentages'), reviewQueue: q }
    expect(dueReviews(state, now, 3)).toHaveLength(0)
    expect(dueReviews(state, now, 5)).toHaveLength(1)
  })

  it('walks the interval ladder on each correct review', () => {
    let q = scheduleReview([], 'reverse_percent', 6, 0, now)
    const expected = [1, 3, 7, 16]
    for (const days of expected) {
      q = advanceReview(q, 'reverse_percent', now)
      expect(q[0].dueAt).toBe(now + days * DAY)
    }
    // Stage 5 is retired: the item leaves the queue entirely.
    q = advanceReview(q, 'reverse_percent', now)
    expect(q).toHaveLength(0)
  })

  it('drops back to stage 0 when missed again', () => {
    let q = scheduleReview([], 'mul_3x2', 7, 0, now)
    q = advanceReview(q, 'mul_3x2', now)
    q = advanceReview(q, 'mul_3x2', now)
    expect(q[0].stage).toBe(2)
    q = scheduleReview(q, 'mul_3x2', 7, 0, now)
    expect(q[0].stage).toBe(0)
  })

  it('resurfaces a missed item one level below where it was missed', () => {
    const state = { ...initialSkillState('percentages'), level: 7, highWaterMark: 7 }
    const item = scheduleReview([], 'reverse_percent', 6, 0, now)[0]
    expect(reviewLevel(state, item)).toBe(5)
  })

  it('never resurfaces below level 1', () => {
    const state = initialSkillState('percentages')
    const item = scheduleReview([], 'pct_50_100', 1, 0, now)[0]
    expect(reviewLevel(state, item)).toBe(1)
  })
})
