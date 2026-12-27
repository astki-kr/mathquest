/**
 * The actual mechanism that was missing. vite-plugin-pwa's injected
 * registerSW.js only calls `serviceWorker.register()` once, on the page's
 * `load` event. Nothing in the app ever asked the browser to re-check for a
 * newer service worker after that — the browser's own background heuristics
 * (roughly once every 24h, on navigation) were the only thing that ever
 * would, and a Home Screen PWA being reopened on iOS is frequently a
 * *resume* of a suspended page, not a fresh navigation, so even that rarely
 * fired. The result: the app could sit on a stale build indefinitely with no
 * actual re-check ever happening, regardless of how long it had been.
 *
 * This makes the moment the app is reopened or refocused — exactly the "next
 * launch" the rest of this app's update philosophy is supposed to hinge on —
 * actively ask the browser to check the network for a newer service worker,
 * and reload once if a new one actually takes over. The reload lands right
 * as the app is being opened, which reads as normal loading, not a
 * disruption — not a periodic background poll that could land mid-answer.
 */
export function setupAutoUpdate(): void {
  if (!navigator.serviceWorker) return

  let reloaded = false
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloaded) return
    reloaded = true
    location.reload()
  })

  const checkForUpdate = () => {
    navigator.serviceWorker.getRegistration().then((reg) => {
      void reg?.update()
    })
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') checkForUpdate()
  })
  checkForUpdate()
}
