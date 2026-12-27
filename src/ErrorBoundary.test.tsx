import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { ErrorBoundary } from './ErrorBoundary'
import { useStore } from './store/useStore'

function Bomb(): never {
  throw new Error('deliberate test crash')
}

beforeEach(() => {
  // React logs the caught error to console.error; silence it so the test
  // output stays readable, the same way React's own test suites do.
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  vi.restoreAllMocks()
  cleanup()
})

describe('ErrorBoundary', () => {
  it('catches a render error instead of unmounting the whole page', () => {
    render(
      <ErrorBoundary>
        <Bomb />
      </ErrorBoundary>,
    )
    expect(screen.getByText("Something didn't load right")).toBeTruthy()
  })

  it('reassures that nothing was lost, rather than looking like data is gone', () => {
    render(
      <ErrorBoundary>
        <Bomb />
      </ErrorBoundary>,
    )
    expect(screen.getByText(/nothing has been lost/i)).toBeTruthy()
  })

  it('"Back to home" resets the screen without touching the save', () => {
    useStore.setState({ screen: 'question' })
    useStore.getState().save.xp = 4200
    render(
      <ErrorBoundary>
        <Bomb />
      </ErrorBoundary>,
    )
    fireEvent.click(screen.getByText('Back to home'))
    expect(useStore.getState().screen).toBe('home')
    expect(useStore.getState().save.xp).toBe(4200)
  })

  it('renders children normally when nothing has crashed', () => {
    render(
      <ErrorBoundary>
        <div>all fine</div>
      </ErrorBoundary>,
    )
    expect(screen.getByText('all fine')).toBeTruthy()
  })
})
