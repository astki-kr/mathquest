import type { SaveState } from '../types'
import { mergeSaves, migrate } from '../store/save'
import { readMirror } from '../store/durable'
import { DAY, isoDate } from './util'

const INSTALL_FLAG_DB = 'mathquest-install'

/** Ask for durable storage. Show nothing to the user either way. */
export async function requestPersistence(): Promise<void> {
  try {
    if (navigator.storage?.persist) await navigator.storage.persist()
  } catch {
    /* not supported, nothing to do */
  }
}

/**
 * A flag in a second storage mechanism. If localStorage has been cleared but
 * this survives, we know there was a previous install and can offer a restore.
 */
export async function markInstalled(): Promise<void> {
  try {
    await idbSet('installed', String(Date.now()))
  } catch {
    /* ignore */
  }
}

export async function hadPreviousInstall(): Promise<boolean> {
  try {
    return (await idbGet('installed')) !== undefined
  } catch {
    return false
  }
}

/**
 * Dismissing the restore offer should mean "stop asking," not just "hide it
 * for this page load" — without this, a device that already has the flag
 * set (from any visit before markInstalled() was gated on real progress)
 * would show the same offer again on every subsequent empty-save load.
 */
export async function clearInstalledFlag(): Promise<void> {
  try {
    await idbDelete('installed')
  } catch {
    /* ignore */
  }
}

function idb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(INSTALL_FLAG_DB, 1)
    req.onupgradeneeded = () => req.result.createObjectStore('kv')
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function idbSet(key: string, value: string) {
  const db = await idb()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction('kv', 'readwrite')
    tx.objectStore('kv').put(value, key)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
}

async function idbGet(key: string): Promise<string | undefined> {
  const db = await idb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction('kv', 'readonly')
    const req = tx.objectStore('kv').get(key)
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function idbDelete(key: string): Promise<void> {
  const db = await idb()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction('kv', 'readwrite')
    tx.objectStore('kv').delete(key)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
}

export function backupFilename(now = Date.now()): string {
  return `mathquest-backup-${isoDate(now)}.json`
}

export function exportBlob(save: SaveState): Blob {
  return new Blob([JSON.stringify(save, null, 2)], { type: 'application/json' })
}

/**
 * Offer the backup. On iPadOS the share sheet saves into Files or iCloud
 * Drive in two taps, which is why it is tried before the download link.
 */
export async function shareOrDownload(save: SaveState): Promise<'shared' | 'downloaded'> {
  const name = backupFilename()
  const blob = exportBlob(save)
  const file = new File([blob], name, { type: 'application/json' })

  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'MathQuest backup' })
      return 'shared'
    } catch {
      /* cancelled or unsupported; fall through to the download */
    }
  }

  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
  return 'downloaded'
}

/** Whether a day has passed since the last snapshot. Pure — records nothing. */
export function isBackupDue(save: SaveState): boolean {
  return Date.now() - save.lastBackupAt >= DAY
}

/** Called only once a backup has actually been produced. */
export function recordBackup(save: SaveState): SaveState {
  return { ...save, lastBackupAt: Date.now() }
}

export async function readBackupFile(file: File): Promise<SaveState> {
  const text = await file.text()
  return migrate(JSON.parse(text))
}

/** Import merges, so restoring an old backup never rolls them backwards. */
export function importInto(current: SaveState, incoming: SaveState): SaveState {
  return mergeSaves(current, incoming)
}

export interface StorageHealth {
  /** The browser promised not to evict this origin under pressure. */
  persisted: boolean
  /** A second copy exists in IndexedDB. */
  mirrored: boolean
  /** Running as a Home Screen app rather than a Safari tab. */
  standalone: boolean
  quotaMb: number | null
  usedMb: number | null
}

export async function storageHealth(): Promise<StorageHealth> {
  let persisted = false
  let quotaMb: number | null = null
  let usedMb: number | null = null
  try {
    persisted = (await navigator.storage?.persisted?.()) ?? false
    const est = await navigator.storage?.estimate?.()
    if (est?.quota) quotaMb = Math.round(est.quota / 1_048_576)
    if (est?.usage) usedMb = Math.round((est.usage / 1_048_576) * 10) / 10
  } catch {
    /* not supported */
  }

  let mirrored = false
  try {
    mirrored = (await readMirror()) !== null
  } catch {
    /* ignore */
  }

  // iOS reports Home Screen launches through a non-standard flag.
  const standalone =
    (navigator as { standalone?: boolean }).standalone === true ||
    (typeof matchMedia === 'function' && matchMedia('(display-mode: standalone)').matches)

  return { persisted, mirrored, standalone, quotaMb, usedMb }
}
