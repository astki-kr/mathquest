/**
 * A guaranteed-fresh reload: unregisters every service worker for this
 * origin, clears every Cache Storage entry (the precached app shell), then
 * reloads. For when "force-quit and relaunch" genuinely isn't enough —
 * some mobile browsers resume a suspended tab rather than reloading it, which
 * can leave an old service worker in control indefinitely.
 */
export async function forceUpdate(): Promise<void> {
  try {
    if ('serviceWorker' in navigator) {
      const registrations = await navigator.serviceWorker.getRegistrations()
      await Promise.all(registrations.map((r) => r.unregister()))
    }
  } catch {
    /* best effort */
  }
  try {
    if ('caches' in window) {
      const keys = await caches.keys()
      await Promise.all(keys.map((k) => caches.delete(k)))
    }
  } catch {
    /* best effort */
  }
  // Cache-bust the navigation itself, not just the service worker's caches.
  const url = new URL(location.href)
  url.searchParams.set('_refresh', String(Date.now()))
  location.replace(url.toString())
}

