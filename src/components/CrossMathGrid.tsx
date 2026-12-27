import { useEffect, useRef, useState } from 'react'
import type { CrossMathPuzzle } from '../types'
import { blankKeysInOrder } from '../skills/crossmathGrid'

interface Props {
  puzzle: CrossMathPuzzle
  onSubmit: (flatAnswer: string) => void
  disabled?: boolean
  /** Reset the grid when a fresh question arrives, but not on a wrong attempt. */
  resetKey: string
}

/**
 * Keyed the same way the generator already keys blanks and answers —
 * "i,j" over the logical (terms x terms) grid, not the doubled (r,c) grid
 * that also holds operator cells. Reusing that key scheme end to end means
 * submitting is just reading `values` back out in `blankKeysInOrder`'s
 * order — no translation between two indexing schemes.
 */
function logicalKey(r: number, c: number): string {
  return `${r / 2},${c / 2}`
}

export function CrossMathGrid({ puzzle, onSubmit, disabled, resetKey }: Props) {
  const { size, cells } = puzzle
  const order = useRef(blankKeysInOrder(puzzle))
  const [values, setValues] = useState<Record<string, string>>({})
  const [selected, setSelected] = useState<string | null>(order.current[0] ?? null)
  const selectedRef = useRef(selected)
  selectedRef.current = selected

  useEffect(() => {
    order.current = blankKeysInOrder(puzzle)
    setValues({})
    setSelected(order.current[0] ?? null)
    // resetKey changes only when the question itself changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetKey])

  const type = (ch: string) => {
    if (disabled || !selectedRef.current) return
    const key = selectedRef.current
    setValues((v) => {
      const cur = v[key] ?? ''
      if (ch === '⌫') return { ...v, [key]: cur.slice(0, -1) }
      if (ch === '-') return { ...v, [key]: cur.startsWith('-') ? cur.slice(1) : '-' + cur }
      // A plain crossword cell never needs more than a few digits — this
      // just keeps a stray long key-repeat from growing the field forever.
      if (cur.replace('-', '').length >= 6) return v
      return { ...v, [key]: cur + ch }
    })
  }

  // Arrow keys move selection to the next blank cell in that direction,
  // spatially — skipping over operator/given/unused cells — rather than
  // just stepping through reading order, so it tracks the grid a child
  // actually sees. Digits, '-' and Backspace edit the selected cell, same
  // keys KenKen's grid already uses.
  useEffect(() => {
    if (disabled) return
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
        e.preventDefault()
        if (!selectedRef.current) return
        const [i, j] = selectedRef.current.split(',').map(Number)
        let r = 2 * i
        let c = 2 * j
        const [dr, dc] =
          e.key === 'ArrowUp' ? [-2, 0] : e.key === 'ArrowDown' ? [2, 0] : e.key === 'ArrowLeft' ? [0, -2] : [0, 2]
        for (let step = r + dr, stepC = c + dc; step >= 0 && step < size && stepC >= 0 && stepC < size; step += dr, stepC += dc) {
          const cell = cells[step][stepC]
          if (cell.kind === 'number' && !cell.given) {
            setSelected(logicalKey(step, stepC))
            return
          }
        }
      } else if (e.key === 'Backspace' || e.key === 'Delete') {
        e.preventDefault()
        type('⌫')
      } else if (e.key === '-') {
        e.preventDefault()
        type('-')
      } else if (/^[0-9]$/.test(e.key)) {
        e.preventDefault()
        type(e.key)
      }
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [disabled, size])

  const complete = order.current.every((key) => (values[key] ?? '').length > 0)
  const maxDim = size <= 5 ? 300 : size <= 7 ? 380 : 420

  return (
    <div className="no-select">
      <div
        className="grid gap-0 mx-auto"
        style={{ gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))`, maxWidth: maxDim }}
      >
        {cells.flatMap((row, r) =>
          row.map((cell, c) => {
            if (cell.kind === 'blank') {
              return <div key={`${r}-${c}`} className="aspect-square" />
            }
            if (cell.kind === 'op') {
              return (
                <div
                  key={`${r}-${c}`}
                  className={`aspect-square flex items-center justify-center font-semibold ${
                    size >= 9 ? 'text-base' : 'text-lg sm:text-xl'
                  } ${cell.value === '=' ? 'text-accent2' : 'text-muted'}`}
                >
                  {cell.value}
                </div>
              )
            }
            const key = logicalKey(r, c)
            const isSelected = selected === key
            if (cell.given) {
              return (
                <div
                  key={`${r}-${c}`}
                  className={`aspect-square flex items-center justify-center rounded-lg border border-edge bg-surface font-semibold ${
                    size >= 9 ? 'text-base' : 'text-lg sm:text-xl'
                  }`}
                >
                  {cell.value}
                </div>
              )
            }
            const text = values[key] ?? ''
            return (
              <button
                key={`${r}-${c}`}
                type="button"
                disabled={disabled}
                onClick={() => setSelected(key)}
                className={`aspect-square flex items-center justify-center rounded-lg border font-semibold transition ${
                  size >= 9 ? 'text-base' : 'text-lg sm:text-xl'
                } ${isSelected ? 'bg-accent2 text-ink border-accent2' : 'bg-card border-edge text-slate-100'}`}
                aria-label={`Blank at row ${r / 2 + 1}, column ${c / 2 + 1}`}
                aria-selected={isSelected}
              >
                {text || <span className={isSelected ? 'text-ink/50' : 'text-muted'}>?</span>}
              </button>
            )
          }),
        )}
      </div>

      <div className="grid grid-cols-5 gap-1.5 mt-3">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '⌫'].map((k) => (
          <button
            key={k}
            type="button"
            disabled={disabled || !selected}
            onClick={() => type(k)}
            className="btn min-h-[40px] text-base font-semibold bg-card border border-edge"
          >
            {k}
          </button>
        ))}
      </div>

      <button
        className="btn-primary w-full mt-2"
        disabled={disabled || !complete}
        onClick={() => onSubmit(order.current.map((key) => values[key] ?? '').join(','))}
      >
        Check
      </button>
    </div>
  )
}

/** Read-only, for the worked explanation after a second miss. */
export function CrossMathSolution({ puzzle, solution }: { puzzle: CrossMathPuzzle; solution: string }) {
  const { size, cells } = puzzle
  const order = blankKeysInOrder(puzzle)
  const values = solution.split(',')
  const valueOf = (r: number, c: number): string => {
    const idx = order.indexOf(logicalKey(r, c))
    return idx >= 0 ? values[idx] : ''
  }

  return (
    <div
      className="grid gap-0 mx-auto mt-2"
      style={{ gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))`, maxWidth: 260 }}
    >
      {cells.flatMap((row, r) =>
        row.map((cell, c) => {
          if (cell.kind === 'blank') return <div key={`${r}-${c}`} className="aspect-square" />
          if (cell.kind === 'op') {
            return (
              <div
                key={`${r}-${c}`}
                className={`aspect-square flex items-center justify-center text-sm font-semibold ${
                  cell.value === '=' ? 'text-accent2' : 'text-muted'
                }`}
              >
                {cell.value}
              </div>
            )
          }
          return (
            <div
              key={`${r}-${c}`}
              className={`aspect-square flex items-center justify-center rounded-lg border text-sm font-semibold ${
                cell.given ? 'border-edge bg-surface' : 'border-accent2/40 bg-accent2/10'
              }`}
            >
              {cell.given ? cell.value : valueOf(r, c)}
            </div>
          )
        }),
      )}
    </div>
  )
}
