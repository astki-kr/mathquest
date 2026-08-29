import { useState } from 'react'
import type { Lang, ScaffoldStep } from '../types'
import { answersMatch } from '../lib/util'

interface Props {
  steps: ScaffoldStep[]
  lang: Lang
}

/**
 * The visible breakdown for word problems. It does not reveal the answer and
 * it does not affect scoring — it just makes the shape of the problem obvious.
 */
export function Scaffold({ steps, lang }: Props) {
  return (
    <div className="card p-4 space-y-3 bg-surface animate-rise">
      <div className="text-xs uppercase tracking-wide text-muted">
        {lang === 'de' ? 'Schritt für Schritt' : 'One step at a time'}
      </div>
      {steps.map((step, i) => (
        <Step key={i} index={i + 1} step={step} lang={lang} />
      ))}
    </div>
  )
}

function Step({ index, step, lang }: { index: number; step: ScaffoldStep; lang: Lang }) {
  const [value, setValue] = useState('')
  const solved = value.trim().length > 0 && answersMatch(value, step.answer)

  return (
    <div className="flex items-center gap-3">
      <span className="text-sm text-muted shrink-0 w-16">
        {lang === 'de' ? `Schritt ${index}` : `Step ${index}`}
      </span>
      <span className="flex-1 text-sm">{lang === 'de' ? step.prompt_de : step.prompt_en}</span>
      <input
        inputMode="numeric"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        className={`w-20 text-center rounded-xl bg-ink border px-2 py-2 text-lg outline-none ${
          solved ? 'border-accent text-accent' : 'border-edge'
        }`}
        aria-label={`Step ${index}`}
      />
    </div>
  )
}
