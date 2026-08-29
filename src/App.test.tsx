import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import App from './App'
import { useStore } from './store/useStore'
import { emptySave } from './store/save'
import { answersMatch } from './lib/util'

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
