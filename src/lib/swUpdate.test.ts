// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setupAutoUpdate } from './swUpdate'

function mockServiceWorker(opts: { hadController?: boolean } = {}) {
  const listeners: Record<string, (() => void)[]> = {}
  const registration = { update: vi.fn().mockResolvedValue(undefined) }
  const sw = {
    // A real update replaces an EXISTING controller; a brand-new install has
    // none yet. The two must be distinguishable, since only the former is an
    // actual update worth reloading for.
    controller: opts.hadController ? {} : null,
    addEventListener: (event: string, cb: () => void) => {
      listeners[event] ??= []
      listeners[event].push(cb)
    },
    getRegistration: vi.fn().mockResolvedValue(registration),
    fireControllerChange: () => listeners.controllerchange?.forEach((cb) => cb()),
  }
  Object.defineProperty(navigator, 'serviceWorker', { value: sw, configurable: true })
  return { sw, registration }
}

describe('setupAutoUpdate', () => {
  let reload: ReturnType<typeof vi.fn>

  beforeEach(() => {
    reload = vi.fn()
    Object.defineProperty(window, 'location', {
      value: { ...window.location, reload },
      configurable: true,
    })
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('checks for an update immediately on setup', () => {
    const { sw } = mockServiceWorker()
    setupAutoUpdate()
    expect(sw.getRegistration).toHaveBeenCalled()
  })

  it('checks again every time the page becomes visible — the actual fix', () => {
    // This is the real gap that was found: the default registration only
    // ever checked once, on initial page load, which a resumed (not freshly
    // loaded) Home Screen app frequently never re-triggers. This asserts the
    // thing that makes "reopen the app" actually mean "check for an update."
    const { sw } = mockServiceWorker()
    setupAutoUpdate()
    const callsAtSetup = sw.getRegistration.mock.calls.length

    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
    expect(sw.getRegistration.mock.calls.length).toBeGreaterThan(callsAtSetup)
  })

  it('does not check when the page becomes hidden, only when it becomes visible', () => {
    const { sw } = mockServiceWorker()
    setupAutoUpdate()
    const callsAtSetup = sw.getRegistration.mock.calls.length

    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
    expect(sw.getRegistration.mock.calls.length).toBe(callsAtSetup)
  })

  it('reloads when a NEWER service worker replaces one already controlling the page', () => {
    const { sw } = mockServiceWorker({ hadController: true })
    setupAutoUpdate()
    sw.fireControllerChange()
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('only ever reloads once, even if control changes again', () => {
    const { sw } = mockServiceWorker({ hadController: true })
    setupAutoUpdate()
    sw.fireControllerChange()
    sw.fireControllerChange()
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('does NOT reload on a brand-new install\'s first-ever activation', () => {
    // The actual bug found in practice: controllerchange fires both for a
    // genuine update AND the very first time a service worker ever takes
    // control (nothing to update FROM — there was no prior controller at
    // all). Reloading on that first activation caused every brand-new visit
    // to auto-reload moments after loading, which in turn raced the
    // "has this device been used before?" check on a still-empty save and
    // spuriously triggered the restore-from-backup banner on first use.
    const { sw } = mockServiceWorker({ hadController: false })
    setupAutoUpdate()
    sw.fireControllerChange()
    expect(reload).not.toHaveBeenCalled()
  })

  it('does nothing in a browser with no service worker support, rather than throwing', () => {
    Object.defineProperty(navigator, 'serviceWorker', { value: undefined, configurable: true })
    expect(() => setupAutoUpdate()).not.toThrow()
  })
})
