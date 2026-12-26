import { useEffect, useRef, useState } from 'react'
import type { KenKenPuzzle } from '../types'

interface Props {
  puzzle: KenKenPuzzle
  onSubmit: (flatAnswer: string) => void
  disabled?: boolean
  /** Reset the grid when a fresh question arrives, but not on a wrong attempt. */
  resetKey: string
}

const OP_LABEL: Record<string, string> = { '+': '+', '-': '−', '×': '×', '÷': '÷', '': '' }

/**
 * The cell each cage's clue is printed in: the one nearest the top-left,
 * reading order, same convention every published KenKen uses.
 */
function clueCellOf(cells: [number, number][]): string {
  const sorted = [...cells].sort((a, b) => a[0] - b[0] || a[1] - b[1])
  return `${sorted[0][0]},${sorted[0][1]}`
}

/**
 * Which edges of a cell sit on a cage boundary — that's what gets the thick
 * border. An interior edge (same cage on both sides) stays thin.
 */
function cageOf(size: number, puzzle: KenKenPuzzle): (number | null)[][] {
  const map: (number | null)[][] = Array.from({ length: size }, () => new Array(size).fill(null))
  puzzle.cages.forEach((cage, i) => {
    for (const [r, c] of cage.cells) map[r][c] = i
  })
  return map
}

export function KenKenGrid({ puzzle, onSubmit, disabled, resetKey }: Props) {
  const { size } = puzzle
  const [values, setValues] = useState<string[]>(() => new Array(size * size).fill(''))
  const [selected, setSelected] = useState(0)
  const cageIndex = useRef(cageOf(size, puzzle))
  const clueCells = useRef(new Set(puzzle.cages.map((c) => clueCellOf(c.cells))))
  // setDigit reads through this rather than the `selected` state variable
  // directly, so it is never a stale closure when called from the keyboard
  // handler below (which only resubscribes on disabled/size, not on every
  // selection change).
  const selectedRef = useRef(selected)
  selectedRef.current = selected

  useEffect(() => {
    setValues(new Array(size * size).fill(''))
    setSelected(0)
    cageIndex.current = cageOf(size, puzzle)
    clueCells.current = new Set(puzzle.cages.map((c) => clueCellOf(c.cells)))
    // resetKey changes only when the question itself changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetKey])

  const cageAt = (r: number, c: number) => cageIndex.current[r][c]
  const thickBorder = (r: number, c: number, dr: number, dc: number) => {
    const nr = r + dr
    const nc = c + dc
    if (nr < 0 || nr >= size || nc < 0 || nc >= size) return true
    return cageAt(r, c) !== cageAt(nr, nc)
  }

  const setDigit = (digit: string) => {
    if (disabled) return
    const i = selectedRef.current
    setValues((v) => {
      const next = [...v]
      // Tapping the same digit again on a filled cell clears it — a quick
      // undo without reaching for the eraser.
      next[i] = v[i] === digit && digit !== '' ? '' : digit
      return next
    })
    // The selection stays put after a tap — it moves only when a cell is
    // tapped, never on its own. Auto-advancing used to jump the cursor to
    // the next cell after every digit, which read as the app moving by
    // itself; this is the behaviour the other KenKen already got right.
  }

  // Arrow keys move the selection, digits fill the selected cell, Backspace
  // clears it — the other KenKen already supports all of this; this one had
  // no keyboard handling at all. Useful on a desktop or an iPad with an
  // external keyboard; the on-screen pad covers touch either way.
  useEffect(() => {
    if (disabled) return
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const r = Math.floor(selectedRef.current / size)
      const c = selectedRef.current % size
      if (e.key === 'ArrowUp') {
        e.preventDefault()
        setSelected(Math.max(0, r - 1) * size + c)
      } else if (e.key === 'ArrowDown') {
        e.preventDefault()
        setSelected(Math.min(size - 1, r + 1) * size + c)
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault()
        setSelected(r * size + Math.max(0, c - 1))
      } else if (e.key === 'ArrowRight') {
        e.preventDefault()
        setSelected(r * size + Math.min(size - 1, c + 1))
      } else if (e.key === 'Backspace' || e.key === 'Delete') {
        e.preventDefault()
        setDigit('')
      } else if (/^[1-9]$/.test(e.key) && Number(e.key) <= size) {
        e.preventDefault()
        setDigit(e.key)
      }
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [disabled, size])

  const complete = values.every((v) => v !== '')

  return (
    <div className="no-select">
      <div
        className="grid gap-0 mx-auto bg-edge rounded-xl overflow-hidden"
        style={{ gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))`, maxWidth: size <= 4 ? 320 : 420 }}
      >
        {Array.from({ length: size * size }, (_, i) => {
          const r = Math.floor(i / size)
          const c = i % size
          const cage = puzzle.cages[cageAt(r, c)!]
          const isClueCell = clueCells.current.has(`${r},${c}`)
          const isSelected = selected === i
          const selR = Math.floor(selected / size)
          const selC = selected % size
          // The whole row and column of the selected cell get a faint tint
          // too — not required to answer "where am I typing," but it reads
          // the Latin-square constraint (this row, this column) at a glance,
          // which is the thing that actually makes a KenKen grid legible.
          const isPeer = !isSelected && (r === selR || c === selC)
          return (
            <button
              key={i}
              type="button"
              disabled={disabled}
              onClick={() => setSelected(i)}
              className={`relative aspect-square flex items-center justify-center text-xl sm:text-2xl font-semibold transition ${
                isSelected
                  ? 'bg-accent2 text-ink'
                  : isPeer
                    ? 'bg-accent2/15 text-slate-100'
                    : 'bg-surface text-slate-100'
              }`}
              style={{
                borderTop: `${thickBorder(r, c, -1, 0) ? 2 : 1}px solid ${thickBorder(r, c, -1, 0) ? '#8fa3c7' : '#2a3a5c'}`,
                borderLeft: `${thickBorder(r, c, 0, -1) ? 2 : 1}px solid ${thickBorder(r, c, 0, -1) ? '#8fa3c7' : '#2a3a5c'}`,
                borderRight: thickBorder(r, c, 0, 1) ? '2px solid #8fa3c7' : 'none',
                borderBottom: thickBorder(r, c, 1, 0) ? '2px solid #8fa3c7' : 'none',
              }}
              aria-label={`Row ${r + 1}, column ${c + 1}`}
              aria-selected={isSelected}
            >
              {isClueCell && (
                <span
                  className={`absolute top-0.5 left-1 text-[10px] font-bold ${
                    isSelected ? 'text-ink/70' : 'text-accent2'
                  }`}
                >
                  {cage.target}
                  {OP_LABEL[cage.op]}
                </span>
              )}
              <span data-testid={`kenken-cell-${r}-${c}`}>{values[i]}</span>
            </button>
          )
        })}
      </div>

      <div className="grid gap-2 mt-4" style={{ gridTemplateColumns: `repeat(${Math.min(size, 5)}, minmax(0, 1fr))` }}>
        {Array.from({ length: size }, (_, i) => i + 1).map((n) => (
          <button
            key={n}
            type="button"
            disabled={disabled}
            onClick={() => setDigit(String(n))}
            className="btn min-h-[52px] text-xl font-semibold bg-card border border-edge"
          >
            {n}
          </button>
        ))}
        <button
          type="button"
          disabled={disabled}
          onClick={() => setDigit('')}
          className="btn min-h-[52px] text-lg font-semibold bg-surface border border-edge text-muted"
        >
          ⌫
        </button>
      </div>

      <button
        className="btn-primary w-full mt-3"
        disabled={disabled || !complete}
        onClick={() => onSubmit(values.join(''))}
      >
        Check
      </button>
    </div>
  )
}

/** Read-only, for the worked explanation after a second miss. */
export function KenKenSolution({ puzzle, solution }: { puzzle: KenKenPuzzle; solution: string }) {
  const { size } = puzzle
  const cageIndex = cageOf(size, puzzle)
  const clueCells = new Set(puzzle.cages.map((c) => clueCellOf(c.cells)))
  const thickBorder = (r: number, c: number, dr: number, dc: number) => {
    const nr = r + dr
    const nc = c + dc
    if (nr < 0 || nr >= size || nc < 0 || nc >= size) return true
    return cageIndex[r][c] !== cageIndex[nr][nc]
  }

  return (
    <div
      className="grid gap-0 mx-auto bg-edge rounded-xl overflow-hidden mt-2"
      style={{ gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))`, maxWidth: 240 }}
    >
      {Array.from({ length: size * size }, (_, i) => {
        const r = Math.floor(i / size)
        const c = i % size
        const cage = puzzle.cages[cageIndex[r][c]!]
        const isClueCell = clueCells.has(`${r},${c}`)
        return (
          <div
            key={i}
            className="relative aspect-square flex items-center justify-center bg-surface text-sm font-semibold"
            style={{
              borderTop: `${thickBorder(r, c, -1, 0) ? 2 : 1}px solid ${thickBorder(r, c, -1, 0) ? '#8fa3c7' : '#2a3a5c'}`,
              borderLeft: `${thickBorder(r, c, 0, -1) ? 2 : 1}px solid ${thickBorder(r, c, 0, -1) ? '#8fa3c7' : '#2a3a5c'}`,
              borderRight: thickBorder(r, c, 0, 1) ? '2px solid #8fa3c7' : 'none',
              borderBottom: thickBorder(r, c, 1, 0) ? '2px solid #8fa3c7' : 'none',
            }}
          >
            {isClueCell && (
              <span className="absolute top-0.5 left-1 text-[8px] text-accent2 font-bold">
                {cage.target}
                {OP_LABEL[cage.op]}
              </span>
            )}
            <span>{solution[i]}</span>
          </div>
        )
      })}
    </div>
  )
}
