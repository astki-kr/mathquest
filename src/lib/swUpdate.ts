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

  // `controllerchange` fires both when a genuinely NEWER worker replaces an
  // older one (what this should reload for) AND the very first time a
  // service worker ever activates on a brand-new visit (nothing to update
  // FROM — there was no prior controller at all). Conflating the two meant
  // every first-time visit triggered a pointless automatic reload moments
  // after loading, which in turn raced the "has this device been used
  // before?" check on a still-empty save and spuriously triggered the
  // restore-from-backup banner — not a cosmetic glitch, an extra element
  // rendered above every screen, including mid-question. Only reload when
  // there was already a controller in place before this ran.
  const hadControllerAlready = Boolean(navigator.serviceWorker.controller)
  let reloaded = false
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadControllerAlready || reloaded) return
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
