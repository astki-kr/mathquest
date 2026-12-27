import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import App from './App'
import { useStore } from './store/useStore'
import { emptySave, load } from './store/save'
import { answersMatch } from './lib/util'
import { clearInstalledFlag } from './lib/backup'
import { blankKeysInOrder } from './skills/crossmathGrid'

/**
 * A smoke test that drives the real UI. It catches runtime errors in the
 * screens, and — because it reads what is actually rendered — it is also where
 * the "no failure vocabulary anywhere in the UI" rule is enforced.
 */

/** Nothing in this app may ever say any of these to them. */
const BANNED = /\b(wrong|incorrect|oops|failed|failure|bad job|try harder)\b/i

function resetStore() {
  localStorage.clear()
  useStore.setState({
    save: emptySave(),
    screen: 'home',
    engine: null,
    served: null,
    phase: 'asking',
    attempt: 1,
    hintUsed: false,
    clueOpen: false,
    summary: null,
    freshMilestones: [],
    levelUp: null,
    reserved: false,
  })
}

beforeEach(resetStore)
afterEach(cleanup)

describe('app shell', () => {
  it('renders the home screen with the three entry points', () => {
    render(<App />)
    expect(screen.getByText('MathQuest')).toBeTruthy()
    expect(screen.getByText('Daily Challenge')).toBeTruthy()
    expect(screen.getByText('Quick Session')).toBeTruthy()
    expect(screen.getByText('Topic Practice')).toBeTruthy()
  })

  it('keeps the home screen compact — the streak card is a single row, no 30-day grid', () => {
    // Reported as "a big box with only a small green box inside" — the
    // heatmap collapsing visually. Removed from this screen entirely rather
    // than re-patched again; the detailed history still lives in Parent view.
    render(<App />)
    expect(screen.getByText('day streak')).toBeTruthy()
    expect(screen.getByText('longest')).toBeTruthy()
    expect(document.querySelector('[style*="grid-template-columns"]')).toBeNull()
  })

  it('opens the daily challenge setup with a 3 and a 5 option', () => {
    render(<App />)
    fireEvent.click(screen.getByText('Daily Challenge'))
    expect(screen.getByText('3')).toBeTruthy()
    expect(screen.getByText('5')).toBeTruthy()
  })

  it('shows every skill on the skill map', () => {
    render(<App />)
    fireEvent.click(screen.getByText('Topic Practice'))
    expect(screen.getByText('Multiplication')).toBeTruthy()
    expect(screen.getByText('Series & Patterns')).toBeTruthy()
    expect(screen.getByText('Word Problems')).toBeTruthy()
  })

  it('reaches the parent dashboard', () => {
    render(<App />)
    fireEvent.click(screen.getByText('Parent view'))
    expect(screen.getByText('This week')).toBeTruthy()
    expect(screen.getByText('Most-missed question types')).toBeTruthy()
  })
})

/** Answer the current question correctly, whatever its input type. */
function answerCorrectly() {
  const served = useStore.getState().served!
  const q = served.question
  if (q.answerType === 'choice') {
    const target = q.choices!.find((c) => answersMatch(c, q.answer))!
    fireEvent.click(screen.getByRole('button', { name: target }))
  } else {
    act(() => {
      useStore.getState().answer(String(q.answer))
    })
  }
}

describe('playing a session', () => {
  it('plays a daily challenge end to end and lands on the summary', () => {
    render(<App />)
    act(() => {
      useStore.getState().startSession('daily', 3)
    })

    let guard = 0
    while (useStore.getState().screen === 'question' && guard++ < 40) {
      if (useStore.getState().phase === 'glossary') {
        fireEvent.click(screen.getByText('Got it'))
        continue
      }
      answerCorrectly()
      const next = screen.queryByRole('button', { name: /^Next$|Try it in English/ })
      if (next) fireEvent.click(next)
    }

    expect(useStore.getState().screen).toBe('summary')
    expect(screen.getByText(/right today\./)).toBeTruthy()
  })

  it('never shows a fraction or a percentage on the summary', () => {
    render(<App />)
    act(() => useStore.getState().startSession('quick', 12))
    let guard = 0
    while (useStore.getState().screen === 'question' && guard++ < 80) {
      if (useStore.getState().phase === 'glossary') {
        fireEvent.click(screen.getByText('Got it'))
        continue
      }
      answerCorrectly()
      const next = screen.queryByRole('button', { name: /^Next$|Try it in English/ })
      if (next) fireEvent.click(next)
    }
    const heading = screen.getByRole('heading', { level: 1 }).textContent ?? ''
    expect(heading).not.toMatch(/%/)
    expect(heading).not.toMatch(/\d+\s*\/\s*\d+/)
  })
})

describe('failure handling', () => {
  it('gives a clue and re-opens the input on a first miss, with no failure state', () => {
    render(<App />)
    act(() => useStore.getState().startSession('topic', 8, 'arith_mul'))
    if (useStore.getState().phase === 'glossary') fireEvent.click(screen.getByText('Got it'))

    act(() => useStore.getState().answer('-99999'))

    expect(useStore.getState().phase).toBe('hint')
    expect(useStore.getState().attempt).toBe(2)
    // Still answerable — the input did not close.
    expect(screen.queryByRole('button', { name: /^Next$/ })).toBeNull()
    expect(document.body.textContent ?? '').not.toMatch(BANNED)
  })

  it('shows a worked explanation in neutral language after a second miss', () => {
    render(<App />)
    act(() => useStore.getState().startSession('topic', 8, 'arith_mul'))
    if (useStore.getState().phase === 'glossary') fireEvent.click(screen.getByText('Got it'))

    act(() => useStore.getState().answer('-99999'))
    act(() => useStore.getState().answer('-99999'))

    expect(useStore.getState().phase).toBe('explain')
    expect(screen.getByText("Let's work it through.")).toBeTruthy()
    expect(document.body.textContent ?? '').not.toMatch(BANNED)
  })

  it('uses no failure vocabulary anywhere across a whole missed session', () => {
    render(<App />)
    act(() => useStore.getState().startSession('quick', 12))
    let guard = 0
    while (useStore.getState().screen === 'question' && guard++ < 120) {
      if (useStore.getState().phase === 'glossary') {
        fireEvent.click(screen.getByText('Got it'))
        continue
      }
      const phase = useStore.getState().phase
      if (phase === 'asking' || phase === 'hint') {
        // Miss everything, twice.
        act(() => useStore.getState().answer('-99999'))
      }
      expect(document.body.textContent ?? '').not.toMatch(BANNED)
      const next = screen.queryByRole('button', { name: /^Next$|Try it in English/ })
      if (next) fireEvent.click(next)
    }
    expect(document.body.textContent ?? '').not.toMatch(BANNED)
    // XP never went down, even after missing everything.
    expect(useStore.getState().save.xp).toBeGreaterThanOrEqual(0)
  })

  it('always offers a clue before answering', () => {
    render(<App />)
    act(() => useStore.getState().startSession('topic', 8, 'percentages'))
    if (useStore.getState().phase === 'glossary') fireEvent.click(screen.getByText('Got it'))
    expect(screen.getByText('Give me a clue')).toBeTruthy()
  })
})

describe('the answer field', () => {
  /** Get to a question that is typed rather than tapped. */
  function startTypedQuestion() {
    render(<App />)
    act(() => useStore.getState().startSession('topic', 8, 'arith_mul'))
    if (useStore.getState().phase === 'glossary') fireEvent.click(screen.getByText('Got it'))
    return useStore.getState().served!.question
  }

  it('shows a placeholder before anything is typed', () => {
    startTypedQuestion()
    expect(screen.getByLabelText('Your answer').textContent).toContain('Your answer')
  })

  it('shows each digit as it is entered', () => {
    startTypedQuestion()
    fireEvent.click(screen.getByRole('button', { name: '4' }))
    expect(screen.getByLabelText('Your answer').textContent).toContain('4')
    fireEvent.click(screen.getByRole('button', { name: '2' }))
    expect(screen.getByLabelText('Your answer').textContent).toContain('42')
  })

  it('removes a digit on backspace', () => {
    startTypedQuestion()
    fireEvent.click(screen.getByRole('button', { name: '4' }))
    fireEvent.click(screen.getByRole('button', { name: '2' }))
    fireEvent.click(screen.getByRole('button', { name: '⌫' }))
    expect(screen.getByLabelText('Your answer').textContent).toContain('4')
    expect(screen.getByLabelText('Your answer').textContent).not.toContain('42')
  })

  it('clears the field for the next question', () => {
    const q = startTypedQuestion()
    act(() => useStore.getState().answer(String(q.answer)))
    fireEvent.click(screen.getByRole('button', { name: /^Next$/ }))
    expect(screen.getByLabelText('Your answer').textContent).toContain('Your answer')
  })

  it('accepts a physical keyboard, and Enter submits exactly once', () => {
    const q = startTypedQuestion()
    const answer = String(q.answer)
    for (const ch of answer) fireEvent.keyDown(window, { key: ch })
    expect(screen.getByLabelText('Your answer').textContent).toContain(answer)

    fireEvent.keyDown(window, { key: 'Enter' })
    expect(useStore.getState().phase).toBe('correct')
    // One question consumed, not two.
    expect(useStore.getState().save.events).toHaveLength(1)
  })

  it('is not shown for multiple-choice questions', () => {
    render(<App />)
    act(() => useStore.getState().startSession('topic', 8, 'deduction'))
    if (useStore.getState().phase === 'glossary') fireEvent.click(screen.getByText('Got it'))
    if (useStore.getState().served!.question.answerType === 'choice') {
      expect(screen.queryByLabelText('Your answer')).toBeNull()
    }
  })
})

describe('scaffold boxes', () => {
  it('do not leak keystrokes into the main answer field', () => {
    render(<App />)
    // Word problems level 3 always shows the scaffold.
    act(() => {
      useStore.setState((s) => {
        s.save.skills.word_problems.level = 3
        s.save.skills.word_problems.highWaterMark = 3
        return { save: { ...s.save } }
      })
      useStore.getState().startSession('topic', 8, 'word_problems')
    })
    if (useStore.getState().phase === 'glossary') fireEvent.click(screen.getByText('Got it'))

    const step = screen.queryByLabelText('Step 1')
    if (!step) return // this rung is multiple choice; nothing to leak into
    fireEvent.keyDown(step, { key: '7' })
    const field = screen.queryByLabelText('Your answer')
    if (field) expect(field.textContent).toContain('Your answer')
  })
})

describe('progress survives a bad read', () => {
  it('does not overwrite real history when the save cannot be read at boot', async () => {
    // A real history, as it would sit on the iPad.
    const real = emptySave()
    real.totals.questions = 480
    real.xp = 4800
    real.skills.arith_mul.level = 7
    real.skills.arith_mul.highWaterMark = 7
    localStorage.setItem('mathquest.v1', JSON.stringify(real))

    // Boot hits a transient read failure — the thing that used to reset him.
    const getItem = Storage.prototype.getItem
    const spy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('SecurityError')
    })
    const result = load()
    expect(result.status).toBe('failed')
    spy.mockRestore()
    void getItem

    // The app carries on with the empty save it was handed, and an answer is
    // committed — the exact sequence that used to erase everything.
    useStore.setState({ save: result.save, loadStatus: result.status, hydrated: true })
    render(<App />)
    act(() => useStore.getState().startSession('topic', 8, 'arith_mul'))
    if (useStore.getState().phase === 'glossary') fireEvent.click(screen.getByText('Got it'))
    act(() => useStore.getState().answer(String(useStore.getState().served!.question.answer)))

    // Storage still holds the real history: the guard refused the write.
    const stored = JSON.parse(localStorage.getItem('mathquest.v1')!)
    expect(stored.totals.questions).toBe(480)
    expect(stored.xp).toBe(4800)
    expect(stored.skills.arith_mul.highWaterMark).toBe(7)
  })

  it('recovers the real history on the next launch', async () => {
    const real = emptySave()
    real.totals.questions = 480
    real.xp = 4800
    localStorage.setItem('mathquest.v1', JSON.stringify(real))

    const r = load()
    expect(r.status).toBe('loaded')
    expect(r.save.totals.questions).toBe(480)
  })
})

describe('Puzzle Mode', () => {
  it('is reachable from the home screen and only serves series and deduction — kenken has its own flow now', () => {
    render(<App />)
    fireEvent.click(screen.getByText('Puzzle Mode'))
    fireEvent.click(screen.getByText('Series & Logic'))
    expect(useStore.getState().screen).toBe('question')

    let guard = 0
    const seen = new Set<string>()
    while (useStore.getState().screen === 'question' && guard++ < 60) {
      if (useStore.getState().phase === 'glossary') {
        fireEvent.click(screen.getByText('Got it'))
        continue
      }
      seen.add(useStore.getState().served!.question.skillId)
      answerCorrectly()
      const next = screen.queryByRole('button', { name: /^Next$|Try it in English/ })
      if (next) fireEvent.click(next)
    }

    expect(useStore.getState().screen).toBe('summary')
    for (const id of seen) {
      expect(['series', 'deduction']).toContain(id)
      expect(id).not.toBe('kenken')
    }
  })

  it('only ever repeats series back-to-back, never deduction', () => {
    // See the matching engine-level test for why an occasional series-series
    // repeat is accepted (there is no safe non-weak alternative in a
    // two-skill pool right after the opener or right before the closer),
    // while deduction must never repeat, open, or close.
    render(<App />)
    act(() => useStore.getState().startSession('puzzle', 10))
    let last: string | null = null
    let guard = 0
    while (useStore.getState().screen === 'question' && guard++ < 60) {
      if (useStore.getState().phase === 'glossary') {
        fireEvent.click(screen.getByText('Got it'))
        continue
      }
      const current = useStore.getState().served!.question.skillId
      if (current === last) expect(current).toBe('series')
      last = current
      answerCorrectly()
      const next = screen.queryByRole('button', { name: /^Next$|Try it in English/ })
      if (next) fireEvent.click(next)
    }
  })

  it('opens and closes on series, never on deduction', () => {
    for (let i = 0; i < 10; i++) {
      resetStore()
      render(<App />)
      act(() => useStore.getState().startSession('puzzle', 10))
      const opener = useStore.getState().served!.question.skillId
      expect(opener).not.toBe('deduction')

      let guard = 0
      let closer: string | null = null
      while (useStore.getState().screen === 'question' && guard++ < 60) {
        if (useStore.getState().phase === 'glossary') {
          fireEvent.click(screen.getByText('Got it'))
          continue
        }
        closer = useStore.getState().served!.question.skillId
        answerCorrectly()
        const next = screen.queryByRole('button', { name: /^Next$|Try it in English/ })
        if (next) fireEvent.click(next)
      }
      expect(closer).not.toBe('deduction')
      cleanup()
    }
  })
})

describe('KenKen grid interaction', () => {
  function startKenKen() {
    render(<App />)
    act(() => useStore.getState().startSession('topic', 8, 'kenken'))
    if (useStore.getState().phase === 'glossary') fireEvent.click(screen.getByText('Got it'))
    return useStore.getState().served!.question
  }

  function fillGrid(solutionString: string, size: number) {
    for (let i = 0; i < size * size; i++) {
      const r = Math.floor(i / size)
      const c = i % size
      fireEvent.click(screen.getByLabelText(`Row ${r + 1}, column ${c + 1}`))
      fireEvent.click(screen.getByRole('button', { name: solutionString[i] }))
    }
  }

  it('renders one cell per grid square and a Check button', () => {
    const q = startKenKen()
    const size = q.grid!.size
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        expect(screen.getByLabelText(`Row ${r + 1}, column ${c + 1}`)).toBeTruthy()
      }
    }
    expect(screen.getByRole('button', { name: 'Check' })).toBeTruthy()
  })

  it('solves correctly when the full solution is entered', () => {
    const q = startKenKen()
    const size = q.grid!.size
    fillGrid(String(q.answer), size)
    fireEvent.click(screen.getByRole('button', { name: 'Check' }))
    expect(useStore.getState().phase).toBe('correct')
  })

  it('keeps what was typed after a wrong attempt, instead of clearing the grid', () => {
    const q = startKenKen()
    const size = q.grid!.size
    const solution = String(q.answer)
    // Swap the first two digits so it is wrong, but still fully filled.
    const wrong = solution[1] + solution[0] + solution.slice(2)
    fillGrid(wrong, size)
    fireEvent.click(screen.getByRole('button', { name: 'Check' }))

    expect(useStore.getState().phase).toBe('hint')
    // The grid still shows what was typed — nothing was erased.
    const firstCell = screen.getByLabelText('Row 1, column 1')
    expect(firstCell.textContent).toContain(wrong[0])
  })

  it('shows the solved grid in the worked explanation after a second miss', () => {
    const q = startKenKen()
    const size = q.grid!.size
    const solution = String(q.answer)
    const wrong = solution[1] + solution[0] + solution.slice(2)
    fillGrid(wrong, size)
    fireEvent.click(screen.getByRole('button', { name: 'Check' }))
    // The grid keeps what was typed after a miss (tested elsewhere), so the
    // second attempt re-checks the same values without re-filling — tapping
    // the same digit again on a filled cell toggles it off, so re-filling
    // here would wrongly empty the grid rather than leave it as it was.
    fireEvent.click(screen.getByRole('button', { name: 'Check' }))

    expect(useStore.getState().phase).toBe('explain')
    expect(screen.getByText("Let's work it through.")).toBeTruthy()
  })

  it('marks exactly one cell as selected, and moves that mark when a different cell is tapped', () => {
    // Visible selection was the actual bug report: the highlight was a 20%
    // -opacity tint, too faint to notice on the dark surface. Fixed to a
    // solid fill; this asserts the underlying state is unambiguous (exactly
    // one cell, and it tracks the tap) rather than testing specific colours,
    // which jsdom cannot render anyway.
    const q = startKenKen()
    const size = q.grid!.size
    const selectedCells = () =>
      Array.from({ length: size * size }, (_, i) => {
        const r = Math.floor(i / size)
        const c = i % size
        return screen.getByLabelText(`Row ${r + 1}, column ${c + 1}`)
      }).filter((el) => el.getAttribute('aria-selected') === 'true')

    expect(selectedCells()).toHaveLength(1)

    const target = size > 1 ? 'Row 2, column 2' : 'Row 1, column 1'
    fireEvent.click(screen.getByLabelText(target))
    const after = selectedCells()
    expect(after).toHaveLength(1)
    expect(after[0]).toBe(screen.getByLabelText(target))
  })

  it('stays on the same cell after a digit, rather than advancing on its own', () => {
    // This is the bug report this test guards against: the selection used to
    // auto-advance to the next cell after every digit, which read as the
    // grid moving by itself. The reference implementation (public/kenken)
    // never does this — the cursor only moves when a cell is tapped.
    startKenKen()
    fireEvent.click(screen.getByLabelText('Row 1, column 1'))
    fireEvent.click(screen.getByRole('button', { name: '1' }))
    fireEvent.click(screen.getByRole('button', { name: '2' }))
    expect(screen.getByTestId('kenken-cell-0-0').textContent).toBe('2')
    expect(screen.getByTestId('kenken-cell-0-1').textContent).toBe('')
  })

  it('accepts arrow keys to move the selection, and digit keys to fill it', () => {
    // The other KenKen supports a full keyboard model (arrows move, digits
    // fill, Backspace clears); this one had none at all.
    const q = startKenKen()
    const size = q.grid!.size
    if (size < 2) return // guard for a degenerate 1x1 config, never actually used

    fireEvent.click(screen.getByLabelText('Row 1, column 1'))
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    fireEvent.keyDown(window, { key: '3' })
    expect(screen.getByTestId('kenken-cell-0-1').textContent).toBe('3')
    expect(screen.getByTestId('kenken-cell-0-0').textContent).toBe('')

    fireEvent.keyDown(window, { key: 'ArrowDown' })
    fireEvent.keyDown(window, { key: '2' })
    expect(screen.getByTestId('kenken-cell-1-1').textContent).toBe('2')

    fireEvent.keyDown(window, { key: 'Backspace' })
    expect(screen.getByTestId('kenken-cell-1-1').textContent).toBe('')
  })

  it('clamps arrow-key movement at the grid edges rather than wrapping', () => {
    const q = startKenKen()
    const size = q.grid!.size
    fireEvent.click(screen.getByLabelText('Row 1, column 1'))
    fireEvent.keyDown(window, { key: 'ArrowUp' })
    fireEvent.keyDown(window, { key: 'ArrowLeft' })
    fireEvent.keyDown(window, { key: '1' })
    // Still at (0,0) — clamped, not wrapped to the far edge.
    expect(screen.getByTestId('kenken-cell-0-0').textContent).toBe('1')
    void size
  })

  it('clears a cell when the same digit is tapped again', () => {
    startKenKen()
    fireEvent.click(screen.getByLabelText('Row 1, column 1'))
    fireEvent.click(screen.getByRole('button', { name: '1' }))
    expect(screen.getByTestId('kenken-cell-0-0').textContent).toBe('1')
    fireEvent.click(screen.getByRole('button', { name: '1' }))
    expect(screen.getByTestId('kenken-cell-0-0').textContent).toBe('')
  })

  it('starts a fresh, empty grid for the next question', () => {
    const q = startKenKen()
    const size = q.grid!.size
    fillGrid(String(q.answer), size)
    fireEvent.click(screen.getByRole('button', { name: 'Check' }))
    fireEvent.click(screen.getByRole('button', { name: /^Next$/ }))

    if (useStore.getState().phase === 'glossary') fireEvent.click(screen.getByText('Got it'))
    for (let i = 0; i < size * size; i++) {
      const r = Math.floor(i / size)
      const c = i % size
      expect(screen.getByTestId(`kenken-cell-${r}-${c}`).textContent).toBe('')
    }
  })
})

describe('CrossMath grid interaction', () => {
  function startCrossMath() {
    render(<App />)
    act(() => useStore.getState().startSession('topic', 8, 'crossmath'))
    if (useStore.getState().phase === 'glossary') fireEvent.click(screen.getByText('Got it'))
    return useStore.getState().served!.question
  }

  function fillBlanks(order: string[], values: string[]) {
    order.forEach((key, idx) => {
      const [i, j] = key.split(',').map(Number)
      fireEvent.click(screen.getByLabelText(`Blank at row ${i + 1}, column ${j + 1}`))
      for (const ch of values[idx]) fireEvent.click(screen.getByRole('button', { name: ch }))
    })
  }

  it('renders one button per blank cell and a Check button', () => {
    const q = startCrossMath()
    const order = blankKeysInOrder(q.crossmath!)
    expect(order.length).toBeGreaterThan(0)
    for (const key of order) {
      const [i, j] = key.split(',').map(Number)
      expect(screen.getByLabelText(`Blank at row ${i + 1}, column ${j + 1}`)).toBeTruthy()
    }
    expect(screen.getByRole('button', { name: 'Check' })).toBeTruthy()
  })

  it('solves correctly when every blank is filled with its real answer', () => {
    const q = startCrossMath()
    const order = blankKeysInOrder(q.crossmath!)
    fillBlanks(order, String(q.answer).split(','))
    fireEvent.click(screen.getByRole('button', { name: 'Check' }))
    expect(useStore.getState().phase).toBe('correct')
  })

  // Bumping the first blank's real value by 1 is guaranteed wrong (a unique
  // puzzle's one real solution can never equal itself plus one) while every
  // other blank stays correct — unlike a fixed guess like "all blanks = 1",
  // which has no guarantee of actually being wrong.
  function wrongAnswer(real: string[]): string[] {
    const copy = [...real]
    copy[0] = String(Number(copy[0]) + 1)
    return copy
  }

  it('keeps what was typed after a wrong attempt, instead of clearing the grid', () => {
    const q = startCrossMath()
    const order = blankKeysInOrder(q.crossmath!)
    const wrong = wrongAnswer(String(q.answer).split(','))
    fillBlanks(order, wrong)
    fireEvent.click(screen.getByRole('button', { name: 'Check' }))

    expect(useStore.getState().phase).toBe('hint')
    const [i, j] = order[0].split(',').map(Number)
    expect(screen.getByLabelText(`Blank at row ${i + 1}, column ${j + 1}`).textContent).toBe(wrong[0])
  })

  it('shows the solved grid in the worked explanation after a second miss', () => {
    const q = startCrossMath()
    const order = blankKeysInOrder(q.crossmath!)
    fillBlanks(order, wrongAnswer(String(q.answer).split(',')))
    fireEvent.click(screen.getByRole('button', { name: 'Check' }))
    fireEvent.click(screen.getByRole('button', { name: 'Check' }))

    expect(useStore.getState().phase).toBe('explain')
    expect(screen.getByText("Let's work it through.")).toBeTruthy()
  })

  it('starts a fresh, empty grid for the next question', () => {
    const q = startCrossMath()
    const order = blankKeysInOrder(q.crossmath!)
    fillBlanks(order, String(q.answer).split(','))
    fireEvent.click(screen.getByRole('button', { name: 'Check' }))
    fireEvent.click(screen.getByRole('button', { name: /^Next$/ }))

    if (useStore.getState().phase === 'glossary') fireEvent.click(screen.getByText('Got it'))
    const nextQ = useStore.getState().served!.question
    const nextOrder = blankKeysInOrder(nextQ.crossmath!)
    const [i, j] = nextOrder[0].split(',').map(Number)
    expect(screen.getByLabelText(`Blank at row ${i + 1}, column ${j + 1}`).textContent?.trim()).not.toMatch(/^-?\d+$/)
  })
})

describe('CrossMath setup screen', () => {
  it('offers CrossMath alongside Series & Logic and KenKen', () => {
    render(<App />)
    fireEvent.click(screen.getByText('Puzzle Mode'))
    expect(screen.getByText('CrossMath')).toBeTruthy()
  })

  it('CrossMath opens the difficulty-picker instead of starting a session', () => {
    render(<App />)
    fireEvent.click(screen.getByText('Puzzle Mode'))
    fireEvent.click(screen.getByText('CrossMath'))
    expect(useStore.getState().screen).toBe('crossmath-setup')
    expect(screen.getByText('Easy')).toBeTruthy()
    expect(screen.getByText('Medium')).toBeTruthy()
    expect(screen.getByText('Hard')).toBeTruthy()
  })

  it('picking a difficulty starts a pure, endless CrossMath session pinned to that level', () => {
    render(<App />)
    fireEvent.click(screen.getByText('Puzzle Mode'))
    fireEvent.click(screen.getByText('CrossMath'))
    fireEvent.click(screen.getByText('Hard'))

    expect(useStore.getState().screen).toBe('question')
    const q = useStore.getState().served!.question
    expect(q.skillId).toBe('crossmath')
    expect(q.crossmath!.size).toBe(9)
    expect(useStore.getState().engine!.config.length).toBe(0)
    expect(useStore.getState().engine!.config.pinnedLevel).toBe(10)
  })

  it('back navigation works at every step', () => {
    render(<App />)
    fireEvent.click(screen.getByText('Puzzle Mode'))
    fireEvent.click(screen.getByText('CrossMath'))
    expect(useStore.getState().screen).toBe('crossmath-setup')
    fireEvent.click(screen.getByText('← Back'))
    expect(useStore.getState().screen).toBe('puzzle-setup')
    fireEvent.click(screen.getByText('← Back'))
    expect(useStore.getState().screen).toBe('home')
  })
})

describe('Daily Challenge: KenKen Puzzle option', () => {
  it('shows a KenKen Puzzle card alongside 3 and 5', () => {
    render(<App />)
    fireEvent.click(screen.getByText('Daily Challenge'))
    expect(screen.getByText('KenKen Puzzle')).toBeTruthy()
  })

  it('plays through a daily KenKen and counts toward the streak', () => {
    render(<App />)
    fireEvent.click(screen.getByText('Daily Challenge'))
    fireEvent.click(screen.getByText('KenKen Puzzle'))

    expect(useStore.getState().served!.question.skillId).toBe('kenken')
    if (useStore.getState().phase === 'glossary') fireEvent.click(screen.getByText('Got it'))

    const q = useStore.getState().served!.question
    const size = q.grid!.size
    const solution = String(q.answer)
    for (let i = 0; i < size * size; i++) {
      const r = Math.floor(i / size)
      const c = i % size
      fireEvent.click(screen.getByLabelText(`Row ${r + 1}, column ${c + 1}`))
      fireEvent.click(screen.getByRole('button', { name: solution[i] }))
    }
    fireEvent.click(screen.getByRole('button', { name: 'Check' }))
    fireEvent.click(screen.getByRole('button', { name: /^Next$/ }))

    expect(useStore.getState().screen).toBe('summary')
    expect(useStore.getState().streakCounted).toBe(true)
    expect(useStore.getState().save.streak.current).toBe(1)
  })

  it('opens every ordinary daily (3 or 5) on a series question', () => {
    for (const label of ['3', '5']) {
      resetStore()
      render(<App />)
      fireEvent.click(screen.getByText('Daily Challenge'))
      fireEvent.click(screen.getByText(label))
      expect(useStore.getState().served!.question.skillId).toBe('series')
      cleanup()
    }
  })
})

describe('force-update button', () => {
  it('is reachable from the parent view', () => {
    render(<App />)
    fireEvent.click(screen.getByText('Parent view'))
    expect(screen.getByText('Check for the latest version')).toBeTruthy()
  })
})

describe('Puzzle Mode setup screen', () => {
  it('offers Series & Logic and KenKen as two separate choices', () => {
    render(<App />)
    fireEvent.click(screen.getByText('Puzzle Mode'))
    expect(screen.getByText('Series & Logic')).toBeTruthy()
    expect(screen.getByText('KenKen')).toBeTruthy()
  })

  it('Series & Logic starts the interleaved series+deduction session directly', () => {
    render(<App />)
    fireEvent.click(screen.getByText('Puzzle Mode'))
    fireEvent.click(screen.getByText('Series & Logic'))
    expect(useStore.getState().screen).toBe('question')
    expect(useStore.getState().engine!.config.mode).toBe('puzzle')
  })

  it('KenKen opens the size-picker instead of starting a session', () => {
    render(<App />)
    fireEvent.click(screen.getByText('Puzzle Mode'))
    fireEvent.click(screen.getByText('KenKen'))
    expect(useStore.getState().screen).toBe('kenken-setup')
    expect(screen.getByText('4×4')).toBeTruthy()
    expect(screen.getByText('5×5')).toBeTruthy()
    expect(screen.getByText('6×6')).toBeTruthy()
  })

  it('picking a size starts a pure, endless KenKen session pinned to that size', () => {
    render(<App />)
    fireEvent.click(screen.getByText('Puzzle Mode'))
    fireEvent.click(screen.getByText('KenKen'))
    fireEvent.click(screen.getByText('6×6'))

    expect(useStore.getState().screen).toBe('question')
    const q = useStore.getState().served!.question
    expect(q.skillId).toBe('kenken')
    expect(q.grid!.size).toBe(6)
    expect(useStore.getState().engine!.config.length).toBe(0)
    expect(useStore.getState().engine!.config.pinnedLevel).toBe(10)
  })

  it('back navigation works at every step', () => {
    render(<App />)
    fireEvent.click(screen.getByText('Puzzle Mode'))
    fireEvent.click(screen.getByText('KenKen'))
    expect(useStore.getState().screen).toBe('kenken-setup')
    fireEvent.click(screen.getByText('← Back'))
    expect(useStore.getState().screen).toBe('puzzle-setup')
    fireEvent.click(screen.getByText('← Back'))
    expect(useStore.getState().screen).toBe('home')
  })
})

describe('the restore-offer banner only fires on genuine prior progress', () => {
  beforeEach(async () => {
    await clearInstalledFlag()
  })
  afterEach(async () => {
    await clearInstalledFlag()
  })

  it('never shows up across repeated fresh starts with no progress — the actual bug', async () => {
    // This was the real complaint: testing fresh installs repeatedly (clearing
    // storage, trying a new browser, a new device) used to plant the install
    // flag on the very first load regardless of whether anything was ever
    // played, so the very next empty-save load anywhere wrongly offered to
    // restore progress that never existed. Simulates exactly that pattern —
    // several "fresh" app mounts, never answering anything — and asserts the
    // banner never appears.
    for (let i = 0; i < 4; i++) {
      resetStore()
      render(<App />)
      await act(async () => {
        await new Promise((r) => setTimeout(r, 10))
      })
      expect(screen.queryByText(/Restore from a backup/i)).toBeNull()
      cleanup()
    }
  })

  it('does offer to restore once real progress existed and then the save looks empty', async () => {
    // The case this exists for: genuine progress existed (the flag only gets
    // set once totals.questions > 0), then storage was wiped. This must
    // still work — the fix narrows the trigger, it does not remove it.
    resetStore()
    render(<App />)
    act(() => useStore.getState().startSession('topic', 1, 'arith_mul'))
    if (useStore.getState().phase === 'glossary') fireEvent.click(screen.getByText('Got it'))
    act(() => useStore.getState().answer(String(useStore.getState().served!.question.answer)))
    await act(async () => {
      await new Promise((r) => setTimeout(r, 10))
    })
    expect(useStore.getState().save.totals.questions).toBeGreaterThan(0)
    cleanup()

    // Now simulate the save going missing while the install flag (correctly,
    // this time) persists.
    localStorage.clear()
    resetStore()
    render(<App />)
    await act(async () => {
      await new Promise((r) => setTimeout(r, 10))
    })
    expect(screen.queryByText(/Restore from a backup/i)).toBeTruthy()
  })

  it('Dismiss clears the flag, so it does not ask again next time', async () => {
    resetStore()
    render(<App />)
    act(() => useStore.getState().startSession('topic', 1, 'arith_mul'))
    if (useStore.getState().phase === 'glossary') fireEvent.click(screen.getByText('Got it'))
    act(() => useStore.getState().answer(String(useStore.getState().served!.question.answer)))
    await act(async () => {
      await new Promise((r) => setTimeout(r, 10))
    })
    cleanup()

    localStorage.clear()
    resetStore()
    render(<App />)
    await act(async () => {
      await new Promise((r) => setTimeout(r, 10))
    })
    expect(screen.queryByText(/Restore from a backup/i)).toBeTruthy()
    fireEvent.click(screen.getByText('Dismiss'))
    cleanup()

    localStorage.clear()
    resetStore()
    render(<App />)
    await act(async () => {
      await new Promise((r) => setTimeout(r, 10))
    })
    expect(screen.queryByText(/Restore from a backup/i)).toBeNull()
  })
})
