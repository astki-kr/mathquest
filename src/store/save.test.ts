import { describe, expect, it } from 'vitest'
import { completeDaily, emptySave, mergeSaves, migrate } from './save'

describe('streak', () => {
  it('counts showing up, not being right', () => {
    const save = emptySave()
    completeDaily(save, '2026-08-01')
    completeDaily(save, '2026-08-02')
    completeDaily(save, '2026-08-03')
    expect(save.streak.current).toBe(3)
    expect(save.streak.longest).toBe(3)
  })

  it('does not double-count a second daily on the same day', () => {
    const save = emptySave()
    expect(completeDaily(save, '2026-08-01').counted).toBe(true)
    expect(completeDaily(save, '2026-08-01').counted).toBe(false)
    expect(save.streak.current).toBe(1)
  })

  it('earns one freeze per 7-day streak, banking at most two', () => {
    const save = emptySave()
    for (let d = 1; d <= 21; d++) completeDaily(save, `2026-08-${String(d).padStart(2, '0')}`)
    expect(save.streak.current).toBe(21)
    expect(save.streak.freezes).toBe(2)
  })

  it('spends a freeze on a missed day rather than resetting', () => {
    const save = emptySave()
    for (let d = 1; d <= 7; d++) completeDaily(save, `2026-08-${String(d).padStart(2, '0')}`)
    expect(save.streak.freezes).toBe(1)
    // Skips the 8th.
    completeDaily(save, '2026-08-09')
    expect(save.streak.current).toBe(8)
    expect(save.streak.freezes).toBe(0)
  })

  it('resets only when there is no freeze left to cover the gap', () => {
    const save = emptySave()
    completeDaily(save, '2026-08-01')
    completeDaily(save, '2026-08-05')
    expect(save.streak.current).toBe(1)
    expect(save.streak.longest).toBe(1)
  })
})

describe('migrate', () => {
  it('fills in a save that predates a field', () => {
    const s = migrate({ version: 1, xp: 40, skills: { series: { skillId: 'series', level: 4 } } })
    expect(s.skills.series.level).toBe(4)
    expect(s.skills.series.highWaterMark).toBe(4)
    expect(s.skills.series.reviewQueue).toEqual([])
    expect(s.skills.arith_mul.level).toBe(1)
    expect(s.totals.questions).toBe(0)
  })

  it('survives junk', () => {
    expect(migrate(null).xp).toBe(0)
    expect(migrate('nope').xp).toBe(0)
  })
})

describe('merge on import', () => {
  it('never rolls them backwards', () => {
    const current = emptySave()
    current.skills.percentages.level = 6
    current.skills.percentages.highWaterMark = 6
    current.xp = 900

    const oldBackup = emptySave()
    oldBackup.skills.percentages.level = 3
    oldBackup.skills.percentages.highWaterMark = 3
    oldBackup.xp = 200

    const merged = mergeSaves(current, oldBackup)
    expect(merged.skills.percentages.level).toBe(6)
    expect(merged.skills.percentages.highWaterMark).toBe(6)
    expect(merged.xp).toBe(900)
  })

  it('takes the union of the event logs, without duplicates', () => {
    const a = emptySave()
    const b = emptySave()
    const shared = { t: 1000, skillId: 'series', level: 2, lang: 'en' as const, firstTryCorrect: true, secondTryCorrect: null, hintUsed: false, ms: 3000, mode: 'quick' as const, qType: 'series_add' }
    a.events = [shared, { ...shared, t: 2000 }]
    b.events = [shared, { ...shared, t: 3000 }]
    const merged = mergeSaves(a, b)
    expect(merged.events.map((e) => e.t)).toEqual([1000, 2000, 3000])
  })

  it('keeps the better streak record', () => {
    const a = emptySave()
    a.streak = { current: 2, longest: 12, lastCompleted: '2026-08-20', freezes: 1 }
    const b = emptySave()
    b.streak = { current: 30, longest: 4, lastCompleted: '2026-08-28', freezes: 0 }
    expect(mergeSaves(a, b).streak.longest).toBe(12)
  })
})
