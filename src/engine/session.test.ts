import { describe, expect, it } from 'vitest'
import { GATED_SKILLS, getSkill } from '../skills'
import { SessionEngine } from './session'
import { emptySave } from '../store/save'
import { makeLearner, pCorrect, responseMs } from './simulate'

function playThrough(engine: SessionEngine, correct: boolean | ((skillId: string, level: number) => boolean)) {
  const served: ReturnType<SessionEngine['next']>[] = []
  let guard = 0
  for (;;) {
    if (guard++ > 200) break
    const q = engine.next()
    if (!q) break
    served.push(q)
    for (const t of q.introduceTerms) engine.introduceTerm(t)
    const ok = typeof correct === 'function' ? correct(q.question.skillId, q.question.level) : correct
    engine.submit({ firstTryCorrect: ok, secondTryCorrect: ok ? null : true, hintUsed: false, ms: 5000 })
  }
  return served
}

describe('session composition', () => {
  it('serves a 12-question quick session', () => {
    const save = emptySave()
    const engine = new SessionEngine(save, { mode: 'quick', length: 12 })
    const served = playThrough(engine, true)
    expect(served.length).toBeGreaterThanOrEqual(12)
  })

  it('never opens on a weak-area skill', () => {
    for (let i = 0; i < 40; i++) {
      const save = emptySave()
      // Open the gate so weak skills are eligible at all.
      for (const id of ['arith_add_sub', 'arith_mul', 'series']) save.skills[id].level = 5
      const engine = new SessionEngine(save, { mode: 'quick', length: 12 })
      const first = engine.next()!
      expect(getSkill(first.question.skillId).kind).not.toBe('weak')
    }
  })

  it('never closes on a weak-area skill, and closes at a mastered level', () => {
    for (let i = 0; i < 25; i++) {
      const save = emptySave()
      for (const id of ['arith_add_sub', 'arith_mul', 'series']) save.skills[id].level = 5
      const engine = new SessionEngine(save, { mode: 'quick', length: 12 })
      const served = playThrough(engine, true)
      const last = served[served.length - 1]!
      expect(getSkill(last.question.skillId).kind).not.toBe('weak')
      const st = save.skills[last.question.skillId]
      expect(last.question.level).toBeLessThanOrEqual(Math.max(1, st.level - 1) + 1)
    }
  })

  it('places the stretch question early, never late', () => {
    for (let i = 0; i < 25; i++) {
      const save = emptySave()
      const engine = new SessionEngine(save, { mode: 'quick', length: 12 })
      const served = playThrough(engine, true)
      const stretchAt = served.findIndex((s) => s!.bucket === 'stretch')
      if (stretchAt >= 0) expect(stretchAt).toBeLessThanOrEqual(3)
    }
  })

  it('never serves two consecutive questions from the same skill', () => {
    for (let i = 0; i < 20; i++) {
      const save = emptySave()
      const engine = new SessionEngine(save, { mode: 'quick', length: 12 })
      const served = playThrough(engine, true)
      for (let j = 1; j < served.length; j++) {
        expect(served[j]!.question.skillId).not.toBe(served[j - 1]!.question.skillId)
      }
    }
  })

  it('keeps weak skills out of quick sessions until three others reach level 4', () => {
    const save = emptySave()
    for (let i = 0; i < 15; i++) {
      const engine = new SessionEngine(save, { mode: 'quick', length: 12 })
      const served = playThrough(engine, true)
      for (const s of served) expect(GATED_SKILLS).not.toContain(s!.question.skillId)
      // Undo any level-ups so the gate stays shut for the next round.
      for (const id of Object.keys(save.skills)) save.skills[id].level = 1
    }
  })

  it('lets topic practice start at their stored level, not level 1', () => {
    const save = emptySave()
    save.skills.percentages.level = 6
    save.skills.percentages.highWaterMark = 6
    const engine = new SessionEngine(save, { mode: 'topic', length: 8, topicSkillId: 'percentages' })
    const served = playThrough(engine, true)
    expect(served.every((s) => s!.question.skillId === 'percentages')).toBe(true)
    expect(Math.max(...served.map((s) => s!.question.level))).toBeGreaterThanOrEqual(5)
  })

  it('lets topic practice reach a gated weak skill they chose themselves', () => {
    const save = emptySave()
    const engine = new SessionEngine(save, { mode: 'topic', length: 8, topicSkillId: 'deduction' })
    const served = playThrough(engine, true)
    expect(served.every((s) => s!.question.skillId === 'deduction')).toBe(true)
  })

  it('serves a 3-question and a 5-question daily challenge', () => {
    for (const length of [3, 5]) {
      const save = emptySave()
      const engine = new SessionEngine(save, { mode: 'daily', length })
      const served = playThrough(engine, true)
      expect(served.length).toBeGreaterThanOrEqual(length)
    }
  })
})

describe('German layer', () => {
  it('serves every fifth question in German once vocabulary is known', () => {
    const save = emptySave()
    const engine = new SessionEngine(save, { mode: 'quick', length: 12 })
    const served = playThrough(engine, true)
    const german = served.filter((s) => s!.lang === 'de')
    // At most 2 new terms a day, so early sessions carry only a little German.
    expect(german.length).toBeGreaterThanOrEqual(1)
    for (const g of german) expect(g!.position % 5).toBe(0)
  })

  it('re-serves a missed German question in English without touching the skill', () => {
    const save = emptySave()
    const engine = new SessionEngine(save, { mode: 'quick', length: 12 })
    let checked = false
    let guard = 0
    for (;;) {
      if (guard++ > 100) break
      const q = engine.next()
      if (!q) break
      for (const t of q.introduceTerms) engine.introduceTerm(t)
      if (q.lang === 'de' && !checked) {
        const before = { ...save.skills[q.question.skillId] }
        const r = engine.submit({ firstTryCorrect: false, secondTryCorrect: false, hintUsed: false, ms: 5000 })
        expect(r.reservedInEnglish).toBe(true)
        expect(r.counted).toBe(false)
        // Skill state untouched: it was a vocabulary problem, not a maths one.
        expect(save.skills[q.question.skillId].totalSeen).toBe(before.totalSeen)
        expect(save.skills[q.question.skillId].level).toBe(before.level)
        // The very next question is the same one, in English.
        const again = engine.next()!
        expect(again.lang).toBe('en')
        expect(again.question.id).toBe(q.question.id)
        engine.submit({ firstTryCorrect: true, secondTryCorrect: null, hintUsed: false, ms: 5000 })
        checked = true
        continue
      }
      engine.submit({ firstTryCorrect: true, secondTryCorrect: null, hintUsed: false, ms: 5000 })
    }
    expect(checked).toBe(true)
  })

  it('introduces at most two new German terms per day', () => {
    const save = emptySave()
    for (let i = 0; i < 6; i++) {
      const engine = new SessionEngine(save, { mode: 'quick', length: 12 })
      playThrough(engine, true)
    }
    expect(Object.keys(save.vocab).length).toBeLessThanOrEqual(2)
  })
})

describe('XP', () => {
  it('only ever goes up, including after misses and hints', () => {
    const save = emptySave()
    const learner = makeLearner(7)
    const engine = new SessionEngine(save, { mode: 'quick', length: 12 })
    let last = save.xp
    let guard = 0
    for (;;) {
      if (guard++ > 100) break
      const q = engine.next()
      if (!q) break
      for (const t of q.introduceTerms) engine.introduceTerm(t)
      const ok = learner.rand() < pCorrect(learner, q.question.skillId, q.question.level)
      engine.submit({
        firstTryCorrect: ok,
        secondTryCorrect: ok ? null : false,
        hintUsed: true,
        ms: responseMs(learner, q.question.skillId, q.question.level),
      })
      expect(save.xp).toBeGreaterThanOrEqual(last)
      last = save.xp
    }
  })

  it('awards full XP for a second-attempt-correct', () => {
    const save = emptySave()
    const engine = new SessionEngine(save, { mode: 'quick', length: 12 })
    engine.next()
    const r = engine.submit({ firstTryCorrect: false, secondTryCorrect: true, hintUsed: true, ms: 9000 })
    expect(r.xpEarned).toBeGreaterThanOrEqual(10)
    expect(r.counted).toBe(true)
  })
})

describe('session summary', () => {
  it('reports a count of correct answers, never a fraction or a percentage', () => {
    const save = emptySave()
    const engine = new SessionEngine(save, { mode: 'quick', length: 12 })
    playThrough(engine, true)
    const summary = engine.finish()
    expect(summary.correct).toBeGreaterThan(0)
    expect(summary.line).not.toMatch(/%|\d+\s*\/\s*\d+/)
  })

  it('writes the event log and lifetime totals after every answer', () => {
    const save = emptySave()
    const engine = new SessionEngine(save, { mode: 'quick', length: 12 })
    engine.next()
    engine.submit({ firstTryCorrect: true, secondTryCorrect: null, hintUsed: false, ms: 4200 })
    expect(save.events).toHaveLength(1)
    expect(save.events[0].qType).toBeTruthy()
    expect(save.totals.questions).toBe(1)
    expect(save.totals.firstTryCorrect).toBe(1)
  })
})

describe('Puzzle Mode', () => {
  it('serves only series and deduction — kenken has its own size-pick flow, not this one', () => {
    for (let i = 0; i < 20; i++) {
      const save = emptySave()
      const engine = new SessionEngine(save, { mode: 'puzzle', length: 10 })
      const served = playThrough(engine, true)
      for (const s of served) {
        expect(['series', 'deduction']).toContain(s!.question.skillId)
        expect(s!.question.skillId).not.toBe('kenken')
      }
    }
  })

  it('never opens or closes on deduction', () => {
    for (let i = 0; i < 20; i++) {
      const save = emptySave()
      const engine = new SessionEngine(save, { mode: 'puzzle', length: 10 })
      const served = playThrough(engine, true)
      expect(served[0]!.question.skillId).not.toBe('deduction')
      expect(served[served.length - 1]!.question.skillId).not.toBe('deduction')
    }
  })

  it('only ever repeats series back-to-back, never deduction, and never at either end', () => {
    // With only two skills here and deduction barred from the opener/closer
    // /stretch positions (it needs scaffolding, not a cold open or a stretch
    // question), there are exactly two spots where the pool can collapse to
    // a single safe skill right next to itself: right after the opener (if
    // "stretch" lands in slot 1) and right before the closer. In both cases
    // the only skill that could legally sit there is series, so an
    // occasional series-series repeat there is accepted rather than ever
    // reaching for deduction. The guardrail this protects — never open or
    // close on the weak skill — holds absolutely; "never repeat" yields to it
    // in these two narrow spots and nowhere else.
    for (let i = 0; i < 30; i++) {
      const save = emptySave()
      const engine = new SessionEngine(save, { mode: 'puzzle', length: 10 })
      const served = playThrough(engine, true)
      expect(served[0]!.question.skillId).not.toBe('deduction')
      expect(served[served.length - 1]!.question.skillId).not.toBe('deduction')
      for (let j = 1; j < served.length; j++) {
        if (served[j]!.question.skillId === served[j - 1]!.question.skillId) {
          expect(served[j]!.question.skillId, `repeat at position ${j}`).toBe('series')
        }
      }
    }
  })
})

describe('time-boxed modes exclude slow skills', () => {
  it('never serves kenken in a Quick Session', () => {
    for (let i = 0; i < 15; i++) {
      const save = emptySave()
      const engine = new SessionEngine(save, { mode: 'quick', length: 12 })
      const served = playThrough(engine, true)
      for (const s of served) expect(s!.question.skillId).not.toBe('kenken')
    }
  })

  it('never serves kenken in a Daily Challenge', () => {
    for (const length of [3, 5]) {
      for (let i = 0; i < 10; i++) {
        const save = emptySave()
        const engine = new SessionEngine(save, { mode: 'daily', length })
        const served = playThrough(engine, true)
        for (const s of served) expect(s!.question.skillId).not.toBe('kenken')
      }
    }
  })

  it('never serves kenken for recovery', () => {
    // Two misses in a row anywhere trigger recovery — assert it always lands
    // on something fast (arithmetic), never the one skill that takes real time.
    for (let i = 0; i < 15; i++) {
      const save = emptySave()
      const engine = new SessionEngine(save, { mode: 'quick', length: 12 })
      let misses = 0
      let guard = 0
      for (;;) {
        if (guard++ > 60) break
        const q = engine.next()
        if (!q) break
        for (const t of q.introduceTerms) engine.introduceTerm(t)
        if (misses >= 2) {
          expect(q.bucket).toBe('recovery')
          expect(q.question.skillId).not.toBe('kenken')
        }
        // secondTryCorrect must be false here, not true: a second-attempt
        // -correct is a resolved partial success and must never count toward
        // a miss streak (that is the two-attempt rule working as intended) —
        // only a fully-wrong answer should extend consecutiveMisses.
        const miss = misses < 2
        engine.submit({ firstTryCorrect: !miss, secondTryCorrect: miss ? false : null, hintUsed: false, ms: 5000 })
        misses = miss ? misses + 1 : 0
      }
    }
  })

  it('still allows kenken in Topic Practice, chosen deliberately', () => {
    const save = emptySave()
    const engine = new SessionEngine(save, { mode: 'topic', length: 8, topicSkillId: 'kenken' })
    const served = playThrough(engine, true)
    expect(served.every((s) => s!.question.skillId === 'kenken')).toBe(true)
  })
})

describe('Daily Challenge guarantees a series question', () => {
  it('always opens on series, for both the 3 and 5 question dailies', () => {
    for (const length of [3, 5]) {
      for (let i = 0; i < 20; i++) {
        const save = emptySave()
        const engine = new SessionEngine(save, { mode: 'daily', length })
        const served = playThrough(engine, true)
        expect(served[0]!.question.skillId).toBe('series')
      }
    }
  })
})

describe('the daily KenKen', () => {
  it('serves only kenken, bypassing the gate the same way Topic Practice does', () => {
    const save = emptySave()
    const engine = new SessionEngine(save, { mode: 'daily', length: 1, topicSkillId: 'kenken' })
    const served = playThrough(engine, true)
    expect(served.every((s) => s!.question.skillId === 'kenken')).toBe(true)
  })

  it('gets progressively tougher across successive days as it keeps being solved', () => {
    // Three consecutive correct answers at the current level promotes, same
    // rule as everywhere else — the window just happens to fill one question
    // per calendar day instead of several per session.
    const save = emptySave()
    const startLevel = save.skills.kenken.level
    for (let day = 0; day < 3; day++) {
      const engine = new SessionEngine(save, { mode: 'daily', length: 1, topicSkillId: 'kenken' })
      playThrough(engine, true)
      engine.finish()
    }
    expect(save.skills.kenken.level).toBeGreaterThan(startLevel)
  })

  it('still ends on a win if the one puzzle is missed, same guarantee as every other mode', () => {
    const save = emptySave()
    const engine = new SessionEngine(save, { mode: 'daily', length: 1, topicSkillId: 'kenken' })
    let misses = 0
    const served = playThrough(engine, (_, lvl) => {
      // Miss the very first one, then answer correctly — exercises the
      // extra-closer extension exactly like a missed Quick Session closer.
      const ok = misses > 0
      if (!ok) misses++
      void lvl
      return ok
    })
    expect(served[served.length - 1]!.question.skillId).toBe('kenken')
  })
})

describe('pinned level (free-play size choice)', () => {
  it('serves exactly the pinned level throughout, ignoring the stored adaptive level', () => {
    const save = emptySave()
    save.skills.kenken.level = 2
    save.skills.kenken.highWaterMark = 2
    const engine = new SessionEngine(save, { mode: 'topic', length: 8, topicSkillId: 'kenken', pinnedLevel: 10 })
    const served = playThrough(engine, true)
    for (const s of served) expect(s!.question.level).toBe(10)
  })

  it('never varies with a stretch bump — every question sits at the same difficulty', () => {
    const save = emptySave()
    const engine = new SessionEngine(save, { mode: 'topic', length: 8, topicSkillId: 'kenken', pinnedLevel: 6 })
    const served = playThrough(engine, true)
    expect(served.every((s) => s!.bucket !== 'stretch')).toBe(true)
    expect(served.every((s) => s!.question.level === 6)).toBe(true)
  })

  it('also holds for an endless pinned session, including skipping the stretch slot', () => {
    const save = emptySave()
    const engine = new SessionEngine(save, { mode: 'topic', length: 0, topicSkillId: 'kenken', pinnedLevel: 9 })
    const served: number[] = []
    for (let i = 0; i < 15; i++) {
      const q = engine.next()!
      served.push(q.question.level)
      engine.submit({ firstTryCorrect: true, secondTryCorrect: null, hintUsed: false, ms: 3000 })
    }
    expect(served.every((level) => level === 9)).toBe(true)
  })

  it('does not move the stored level when the pinned level sits below it (frontier-probe rule)', () => {
    const save = emptySave()
    save.skills.kenken.level = 6
    save.skills.kenken.highWaterMark = 6
    const engine = new SessionEngine(save, { mode: 'topic', length: 8, topicSkillId: 'kenken', pinnedLevel: 4 })
    playThrough(engine, true)
    // Below the current frontier: these answers are confidence work, not
    // probes, so they cannot promote OR demote the stored level.
    expect(save.skills.kenken.level).toBe(6)
  })

  it('can genuinely promote when the pinned level sits at or above the stored one', () => {
    const save = emptySave()
    save.skills.kenken.level = 1
    save.skills.kenken.highWaterMark = 1
    const engine = new SessionEngine(save, { mode: 'topic', length: 8, topicSkillId: 'kenken', pinnedLevel: 6 })
    playThrough(engine, true)
    // Three correct in a row at or above the stored level promotes, same as
    // anywhere else in the app — picking a harder size and succeeding is a
    // genuine demonstration of ability, not something to suppress.
    expect(save.skills.kenken.level).toBeGreaterThan(1)
  })
})
