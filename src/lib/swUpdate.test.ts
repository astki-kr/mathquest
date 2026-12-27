// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setupAutoUpdate } from './swUpdate'

function mockServiceWorker() {
  const listeners: Record<string, (() => void)[]> = {}
  const registration = { update: vi.fn().mockResolvedValue(undefined) }
  const sw = {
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

  it('reloads once a new service worker actually takes control', () => {
    const { sw } = mockServiceWorker()
    setupAutoUpdate()
    sw.fireControllerChange()
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('only ever reloads once, even if control changes again', () => {
    const { sw } = mockServiceWorker()
    setupAutoUpdate()
    sw.fireControllerChange()
    sw.fireControllerChange()
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('does nothing in a browser with no service worker support, rather than throwing', () => {
    Object.defineProperty(navigator, 'serviceWorker', { value: undefined, configurable: true })
    expect(() => setupAutoUpdate()).not.toThrow()
  })
})
