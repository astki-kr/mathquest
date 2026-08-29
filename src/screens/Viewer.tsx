import { useState } from 'react'
import type { SaveState } from '../types'
import { readBackupFile } from '../lib/backup'
import { Parent } from './Parent'

/**
 * `/viewer` — opens any exported backup on any device. They AirDrop the JSON,
 * you open it here and get the full dashboard without picking up their iPad.
 */
export function Viewer() {
  const [save, setSave] = useState<SaveState | null>(null)
  const [error, setError] = useState<string | null>(null)

  if (save) {
    return (
      <Parent
        override={save}
        title="Backup viewer"
        onBack={() => {
          setSave(null)
        }}
      />
    )
  }

  return (
    <div className="max-w-lg mx-auto px-5 py-10 space-y-5">
      <h1 className="text-2xl font-bold">Backup viewer</h1>
      <p className="text-muted">
        Open a <code className="text-slate-300">mathquest-backup-….json</code> file to see the full dashboard.
        Nothing is uploaded and nothing here is saved — this page only reads the file you pick.
      </p>

      <label className="btn-ghost w-full flex items-center justify-center cursor-pointer">
        Choose a backup file
        <input
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={async (e) => {
            const file = e.target.files?.[0]
            if (!file) return
            try {
              setSave(await readBackupFile(file))
              setError(null)
            } catch {
              setError('That file could not be read.')
            }
          }}
        />
      </label>

      {error && <p className="text-soft">{error}</p>}

      <a className="block text-center text-sm text-muted py-3" href={location.pathname}>
        ← Back to the app
      </a>
    </div>
  )
}
