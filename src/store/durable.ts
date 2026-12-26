import type { SaveState } from '../types'
import { migrate } from './save'

/**
 * IndexedDB mirror of the save.
 *
 * localStorage alone is not enough on iPadOS: Safari treats it as
 * script-writable storage and will clear it, and it can also throw
 * transiently. IndexedDB has a larger quota, is covered by
 * `navigator.storage.persist()`, and — importantly — fails independently of
 * localStorage, so the two together survive far more than either alone.
 *
 * Everything here is best-effort. A rejected promise must never break a
 * session; the caller treats a failure as "no mirror available".
 */

const DB_NAME = 'mathquest'
const DB_VERSION = 1
const STORE = 'kv'
const SAVE_KEY = 'save'

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('no indexedDB'))
      return
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE)
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
    req.onblocked = () => reject(new Error('indexedDB blocked'))
  })
}

async function withStore<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest): Promise<T> {
  const db = await open()
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode)
      const req = fn(tx.objectStore(STORE))
      req.onsuccess = () => resolve(req.result as T)
      req.onerror = () => reject(req.error)
      tx.onabort = () => reject(tx.error)
    })
  } finally {
    db.close()
  }
}

/**
 * Returns null when there is no mirror, or it cannot be read.
 *
 * Always migrated, same as the localStorage read path — a mirror written
 * before a skill existed (e.g. kenken) would otherwise come back missing
 * that key entirely, and `save.skills.kenken.level` anywhere in the app would
 * throw and blank the screen the moment that mirror got adopted.
 */
export async function readMirror(): Promise<SaveState | null> {
  try {
    const raw = await withStore<string | undefined>('readonly', (s) => s.get(SAVE_KEY))
    if (!raw) return null
    return migrate(JSON.parse(raw))
  } catch {
    return null
  }
}

/** Returns whether the write landed. Never throws. */
export async function writeMirror(save: SaveState): Promise<boolean> {
  try {
    // Stored as a string: a structured-clone of the live object can fail on
    // anything non-cloneable that finds its way into state later.
    await withStore('readwrite', (s) => s.put(JSON.stringify(save), SAVE_KEY))
    return true
  } catch {
    return false
  }
}

/**
 * Write a raw, unparsed string to the mirror slot — exists for tests that
 * need to simulate a mirror written before migrate() existed or before a
 * skill shipped, which a type-checked `writeMirror(save: SaveState)` call
 * cannot represent.
 */
export async function writeMirrorRaw(raw: string): Promise<void> {
  await withStore('readwrite', (s) => s.put(raw, SAVE_KEY))
}

export async function clearMirror(): Promise<void> {
  try {
    await withStore('readwrite', (s) => s.delete(SAVE_KEY))
  } catch {
    /* nothing to do */
  }
}
