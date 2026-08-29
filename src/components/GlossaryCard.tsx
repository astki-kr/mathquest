import { VOCAB_BY_DE } from '../i18n/vocab'

interface Props {
  terms: string[]
  onContinue: () => void
}

/** Shown the first time a German term appears, before the question itself. */
export function GlossaryCard({ terms, onContinue }: Props) {
  return (
    <div className="max-w-xl mx-auto px-5 py-8 space-y-5 animate-rise">
      <div className="text-sm uppercase tracking-wide text-accent2">New word</div>
      {terms.map((t) => {
        const term = VOCAB_BY_DE[t]
        if (!term) return null
        return (
          <div key={t} className="card p-6 space-y-3">
            <div className="text-3xl font-bold">{term.de}</div>
            <div className="text-xl text-accent">{term.en}</div>
            <div className="text-muted text-sm border-t border-edge pt-3">
              <div>{term.example_de}</div>
              <div className="text-slate-500">{term.example_en}</div>
            </div>
          </div>
        )
      })}
      <button className="btn-primary w-full" onClick={onContinue}>
        Got it
      </button>
    </div>
  )
}
