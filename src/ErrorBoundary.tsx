import { Component, type ErrorInfo, type ReactNode } from 'react'
import { forceUpdate } from './lib/update'
import { useStore } from './store/useStore'

interface Props {
  children: ReactNode
}

interface State {
  error: Error | null
}

/**
 * The single biggest gap found in an audit after reports of the app "not
 * showing properly" or "sometimes broken": nothing anywhere caught a render
 * error. Any uncaught throw — a bug like the undefined-skill one found and
 * fixed earlier, a corrupted localStorage value, anything — unmounted the
 * entire React tree, leaving a blank white page with no message and no way
 * back, which is indistinguishable from "the site is down."
 *
 * This does not fix the underlying bugs; it stops any one of them from
 * taking out the whole app, and gives a way back that does not touch saved
 * progress.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // eslint-disable-next-line no-console
    console.error('MathQuest crashed:', error, info.componentStack)
  }

  private recover = () => {
    try {
      // Reset to a known-good screen rather than re-rendering whatever just
      // crashed — most render errors are specific to one screen's data, not
      // the whole app.
      useStore.setState({ screen: 'home', engine: null, served: null })
    } catch {
      /* the store itself is not the problem; fall through to a full reload */
    }
    this.setState({ error: null })
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <div className="min-h-screen flex items-center justify-center bg-ink px-6">
        <div className="max-w-sm w-full card p-6 space-y-4 text-center">
          <div className="text-4xl">🛠️</div>
          <h1 className="text-xl font-bold">Something didn't load right</h1>
          <p className="text-muted text-sm">
            Nothing has been lost — progress is saved after every answer. Try going back to the
            home screen, or pull the latest version if this keeps happening.
          </p>
          <div className="space-y-2 pt-2">
            <button className="btn-primary w-full" onClick={this.recover}>
              Back to home
            </button>
            <button
              className="btn-ghost w-full text-sm"
              onClick={() => {
                void forceUpdate()
              }}
            >
              Check for the latest version
            </button>
          </div>
        </div>
      </div>
    )
  }
}
