import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SaveState } from '../types'
import { BACKUP_KEY, STORAGE_KEY, emptySave, isRegression, load, persist, progressOf, rotateBackup } from './save'
import { clearMirror, readMirror, writeMirror, writeMirrorRaw } from './durable'
import { useStore } from './useStore'

/** A save that looks like real use, so regressions are detectable. */
function progressed(questions: number, xp: number, level = 6): SaveState {
  const s = emptySave()
  s.totals.questions = questions
  s.xp = xp
  s.skills.arith_mul.level = level
  s.skills.arith_mul.highWaterMark = level
  s.skills.percentages.level = level
  s.skills.percentages.highWaterMark = level
  return s
}

beforeEach(async () => {
  localStorage.clear()
  await clearMirror()
  vi.restoreAllMocks()
})

afterEach(() => vi.restoreAllMocks())

describe('load reports how it went', () => {
  it('reports a genuine first run as new', () => {
    expect(load().status).toBe('new')
  })

  it('reports a real save as loaded', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progressed(400, 4000)))
    const r = load()
    expect(r.status).toBe('loaded')
    expect(r.save.totals.questions).toBe(400)
  })

  it('falls back to the backup slot when the primary is corrupt', () => {
    localStorage.setItem(STORAGE_KEY, '{ this is not json')
    localStorage.setItem(BACKUP_KEY, JSON.stringify(progressed(250, 2500)))
    const r = load()
    expect(r.status).toBe('recovered')
    expect(r.save.totals.questions).toBe(250)
  })

  it('reports failure rather than newness when storage throws', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('SecurityError')
    })
    // This is the distinction that matters: a failed read must never look
    // like a first run, or the next write erases everything.
    expect(load().status).toBe('failed')
  })
})

describe('the regression guard', () => {
  it('refuses a write that would lose lifetime progress', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progressed(500, 5000)))
    const result = persist(emptySave())
    expect(result.refused).toBe(true)
    // The real save is untouched.
    expect(load().save.totals.questions).toBe(500)
  })

  it('allows an ordinary forward write', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progressed(500, 5000)))
    expect(persist(progressed(501, 5010)).ok).toBe(true)
    expect(load().save.totals.questions).toBe(501)
  })

  it('allows a smaller write when it is explicitly forced', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progressed(500, 5000)))
    expect(persist(emptySave(), { force: true }).ok).toBe(true)
    expect(load().save.totals.questions).toBe(0)
  })

  it('catches a level regression even when counters match', () => {
    const before = progressOf(progressed(100, 1000, 8))
    const after = progressOf(progressed(100, 1000, 3))
    expect(isRegression(before, after)).toBe(true)
  })

  it('reports a storage failure without throwing', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('QuotaExceededError')
    })
    const r = persist(progressed(10, 100))
    expect(r.ok).toBe(false)
    expect(r.refused).toBe(false)
  })
})

describe('the IndexedDB mirror', () => {
  it('round-trips a save', async () => {
    expect(await writeMirror(progressed(120, 1200))).toBe(true)
    const back = await readMirror()
    expect(back?.totals.questions).toBe(120)
  })

  it('returns null when there is nothing mirrored', async () => {
    expect(await readMirror()).toBeNull()
  })
})

describe('the IndexedDB mirror is always migrated', () => {
  it('backfills a skill that did not exist when the mirror was written', async () => {
    // Simulate a mirror written before kenken existed: skills.kenken is
    // simply absent from the stored JSON, the way a real save from before
    // that skill shipped would look.
    const old = progressed(50, 500)
    const raw = JSON.stringify(old)
    const stripped = JSON.parse(raw)
    delete stripped.skills.kenken
    await writeMirrorRaw(JSON.stringify(stripped))

    const mirror = await readMirror()
    expect(mirror).not.toBeNull()
    // This is the actual bug: before the fix, this was undefined, and
    // `save.skills.kenken.level` anywhere in the app would throw and blank
    // the screen the moment this mirror got adopted.
    expect(mirror!.skills.kenken).toBeDefined()
    expect(mirror!.skills.kenken.level).toBe(1)
  })

  it('never lets the daily screen crash from an un-migrated mirror reaching the store', async () => {
    const old = progressed(50, 500)
    const stripped = JSON.parse(JSON.stringify(old))
    delete stripped.skills.kenken
    await writeMirrorRaw(JSON.stringify(stripped))

    localStorage.clear() // forces hydrate() to adopt the mirror wholesale
    const r = load()
    expect(r.status).toBe('new')
    useStore.setState({ save: r.save, loadStatus: r.status, hydrated: false })
    await useStore.getState().hydrate()

    // The access pattern DailySetup.tsx actually uses.
    expect(() => useStore.getState().save.skills.kenken.level).not.toThrow()
  })
})

describe('recovery after storage is cleared', () => {
  it('restores from the mirror when localStorage is wiped', async () => {
    // A real history exists in both places.
    const real = progressed(600, 6000, 7)
    await writeMirror(real)
    localStorage.setItem(STORAGE_KEY, JSON.stringify(real))

    // Safari clears script-writable storage; IndexedDB survives.
    localStorage.clear()

    const r = load()
    expect(r.status).toBe('new')
    useStore.setState({ save: r.save, loadStatus: r.status, hydrated: false })

    await useStore.getState().hydrate()

    const after = useStore.getState()
    expect(after.save.totals.questions).toBe(600)
    expect(after.save.skills.arith_mul.highWaterMark).toBe(7)
    expect(after.loadStatus).toBe('recovered')
    // And it is written back, so the next launch does not need the mirror.
    expect(load().save.totals.questions).toBe(600)
  })

  it('merges forwards when both copies exist, never backwards', async () => {
    await writeMirror(progressed(300, 3000, 8))
    const newer = progressed(500, 5000, 6)
    localStorage.setItem(STORAGE_KEY, JSON.stringify(newer))

    const r = load()
    useStore.setState({ save: r.save, loadStatus: r.status, hydrated: false })
    await useStore.getState().hydrate()

    const merged = useStore.getState().save
    // Takes the best of each, so neither copy can pull the other down.
    expect(merged.totals.questions).toBe(500)
    expect(merged.skills.arith_mul.highWaterMark).toBe(8)
  })

  it('seeds the mirror when only localStorage has data', async () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progressed(80, 800)))
    const r = load()
    useStore.setState({ save: r.save, loadStatus: r.status, hydrated: false })
    await useStore.getState().hydrate()
    // Give the fire-and-forget write a turn.
    await new Promise((resolve) => setTimeout(resolve, 10))
    expect((await readMirror())?.totals.questions).toBe(80)
  })

  it('rotates a backup slot that can rescue a corrupt primary', () => {
    const real = progressed(700, 7000)
    rotateBackup(real)
    localStorage.setItem(STORAGE_KEY, 'corrupted')
    expect(load().save.totals.questions).toBe(700)
  })
})
