import { describe, expect, it } from 'vitest'
import type { Answer, SkillState } from '../types'
import { demotionFloor, initialSkillState, masteredLevel, recordAnswer } from './adaptive'
import { fastThreshold } from '../lib/util'

const OPTS = { fastTrackUsed: false, levelledUpThisSession: false, sessionLevelUps: 0 }

function ans(correct: boolean, level: number, ms = 99_000, resolved = correct): Answer {
  return { correct, resolved, ms, level, timestamp: Date.now(), lang: 'en' }
}

function feed(state: SkillState, answers: Answer[], opts = OPTS) {
  let s = state
  let last = { kind: 'hold' as const, from: s.level, to: s.level }
  for (const a of answers) {
    const r = recordAnswer(s, { ...a, level: s.level }, opts)
    s = r.state
    last = r.change as typeof last
  }
  return { state: s, change: last }
}

describe('promotion', () => {
  it('promotes after three consecutive correct at the current level', () => {
    const { state, change } = feed(initialSkillState('arith_mul'), [ans(true, 1), ans(true, 1), ans(true, 1)])
    expect(change.kind).toBe('promote')
    expect(state.level).toBe(2)
  })

  it('requires four consecutive correct for a weak skill', () => {
    const three = feed(initialSkillState('word_problems'), [ans(true, 1), ans(true, 1), ans(true, 1)])
    expect(three.state.level).toBe(1)
    const four = feed(initialSkillState('word_problems'), [ans(true, 1), ans(true, 1), ans(true, 1), ans(true, 1)])
    expect(four.state.level).toBe(2)
  })

  it('fast-tracks two levels when three correct come in under half the threshold', () => {
    const fast = fastThreshold(1) * 0.3
    const { state, change } = feed(initialSkillState('series'), [
      ans(true, 1, fast), ans(true, 1, fast), ans(true, 1, fast),
    ])
    expect(change.kind).toBe('fast_track')
    expect(state.level).toBe(3)
  })

  it('only allows one fast-track per session', () => {
    const fast = fastThreshold(1) * 0.3
    const { change } = feed(
      initialSkillState('series'),
      [ans(true, 1, fast), ans(true, 1, fast), ans(true, 1, fast)],
      { ...OPTS, fastTrackUsed: true },
    )
    expect(change.kind).toBe('promote')
  })

  it('caps level-ups at one per skill per session', () => {
    const { change } = feed(
      initialSkillState('arith_mul'),
      [ans(true, 1), ans(true, 1), ans(true, 1)],
      { ...OPTS, levelledUpThisSession: true },
    )
    expect(change.kind).toBe('hold')
  })

  it('caps level-ups at three across all skills per session', () => {
    const { change } = feed(
      initialSkillState('arith_mul'),
      [ans(true, 1), ans(true, 1), ans(true, 1)],
      { ...OPTS, sessionLevelUps: 3 },
    )
    expect(change.kind).toBe('hold')
  })

  it('never promotes past level 10', () => {
    const s = { ...initialSkillState('series'), level: 10, highWaterMark: 10 }
    const { state } = feed(s, [ans(true, 10), ans(true, 10), ans(true, 10)])
    expect(state.level).toBe(10)
  })
})

describe('demotion', () => {
  it('demotes after two consecutive misses at the current level', () => {
    const s = { ...initialSkillState('arith_mul'), level: 5, highWaterMark: 5 }
    const { state, change } = feed(s, [ans(false, 5), ans(false, 5)])
    expect(change.kind).toBe('demote')
    expect(state.level).toBe(4)
  })

  it('treats a second-attempt-correct as a partial success, never a demotion trigger', () => {
    const s = { ...initialSkillState('arith_mul'), level: 5, highWaterMark: 5 }
    const partial = { ...ans(false, 5), resolved: true }
    const { state, change } = feed(s, [partial, partial])
    expect(change.kind).toBe('hold')
    expect(state.level).toBe(5)
  })

  it('never demotes below highWaterMark - 2', () => {
    let s: SkillState = { ...initialSkillState('arith_mul'), level: 6, highWaterMark: 6 }
    for (let i = 0; i < 20; i++) s = feed(s, [ans(false, s.level), ans(false, s.level)]).state
    expect(s.level).toBe(demotionFloor({ ...s, highWaterMark: 6 }))
    expect(s.level).toBe(4)
  })

  it('never demotes below level 1', () => {
    let s = initialSkillState('arith_mul')
    for (let i = 0; i < 10; i++) s = feed(s, [ans(false, 1), ans(false, 1)]).state
    expect(s.level).toBe(1)
  })
})

describe('level progress ring', () => {
  it('only ever fills, never runs backwards on a miss', () => {
    let s = initialSkillState('arith_mul')
    s = recordAnswer(s, ans(true, 1), OPTS).state
    const after = s.levelProgress
    expect(after).toBeGreaterThan(0)
    s = recordAnswer(s, ans(false, 1), OPTS).state
    expect(s.levelProgress).toBeGreaterThanOrEqual(after)
  })
})

describe('mastered level', () => {
  it('sits one below the current level, floored at 1', () => {
    expect(masteredLevel({ ...initialSkillState('series'), level: 5, highWaterMark: 6 })).toBe(4)
    expect(masteredLevel(initialSkillState('series'))).toBe(1)
  })
})
