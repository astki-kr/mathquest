import { useState } from 'react'
import { VOCAB } from '../i18n/vocab'
import { useStore } from '../store/useStore'

export function Woerterbuch() {
  const { save, go } = useStore()
  const [open, setOpen] = useState<string | null>(null)
  const learned = VOCAB.filter((v) => save.vocab[v.de])

  return (
    <div className="max-w-2xl mx-auto px-5 py-6 space-y-4">
      <button className="text-muted text-sm py-2" onClick={() => go('home')}>
        ← Back
      </button>
      <h1 className="text-2xl font-bold">Wörterbuch</h1>
      <p className="text-muted text-sm">
        {learned.length} of {VOCAB.length} words so far.
      </p>

      {learned.length === 0 && (
        <div className="card p-6 text-muted">
          No words yet. They turn up on their own as you practise.
        </div>
      )}

      <div className="space-y-2">
        {learned.map((v) => {
          const stat = save.vocab[v.de]
          const isOpen = open === v.de
          return (
            <button
              key={v.de}
              className="card p-4 w-full text-left"
              onClick={() => setOpen(isOpen ? null : v.de)}
            >
              <div className="flex items-baseline justify-between gap-3">
                <span className="font-semibold">{v.de}</span>
                <span className="text-accent">{v.en}</span>
              </div>
              <div className="text-xs text-muted mt-1">seen {stat.seen}×</div>
              {isOpen && (
                <div className="mt-3 pt-3 border-t border-edge text-sm">
                  <div>{v.example_de}</div>
                  <div className="text-muted">{v.example_en}</div>
                </div>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}
