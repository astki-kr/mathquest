import { useEffect, useState } from 'react'
import { DailySetup } from './screens/DailySetup'
import { Home } from './screens/Home'
import { KenKenSetup } from './screens/KenKenSetup'
import { CrossMathSetup } from './screens/CrossMathSetup'
import { PuzzleSetup } from './screens/PuzzleSetup'
import { Parent } from './screens/Parent'
import { QuestionScreen } from './screens/QuestionScreen'
import { SkillMap } from './screens/SkillMap'
import { Summary } from './screens/Summary'
import { Viewer } from './screens/Viewer'
import { Woerterbuch } from './screens/Woerterbuch'
import { useStore } from './store/useStore'
import { clearInstalledFlag, hadPreviousInstall, requestPersistence } from './lib/backup'
import { setupAutoUpdate } from './lib/swUpdate'

export default function App() {
  const screen = useStore((s) => s.screen)
  const loadStatus = useStore((s) => s.loadStatus)
  const hydrate = useStore((s) => s.hydrate)
  const [isViewer, setIsViewer] = useState(location.hash.startsWith('#/viewer'))
  const [offerRestore, setOfferRestore] = useState(false)

  useEffect(() => {
    const onHash = () => setIsViewer(location.hash.startsWith('#/viewer'))
    addEventListener('hashchange', onHash)
    return () => removeEventListener('hashchange', onHash)
  }, [])

  useEffect(() => {
    // The actual fix for "it keeps opening a cached version": check for a
    // newer service worker every time the app is opened or resumed, not just
    // once on the initial page load — see lib/swUpdate.ts for why that was
    // the real gap.
    setupAutoUpdate()
    // Durable storage, asked for silently on first launch.
    void requestPersistence()
    void (async () => {
      // Consult the IndexedDB mirror before deciding anything is missing —
      // it usually outlives localStorage on iPadOS.
      await hydrate()
      const s = useStore.getState()
      const previous = await hadPreviousInstall()
      const stillEmpty = s.save.totals.questions === 0 && s.save.xp === 0
      if (previous && stillEmpty) setOfferRestore(true)
      // markInstalled() no longer fires here — see useStore.ts's commit(),
      // which only records it once genuine progress exists.
    })()
    // Only on mount: this is first-launch bookkeeping.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (isViewer) return <Viewer />

  return (
    <>
      {loadStatus === 'recovered' && (
        <div className="bg-card border-b border-edge px-5 py-3 text-sm text-muted">
          Picked up where you left off from the backup copy.
        </div>
      )}
      {offerRestore && (
        <div className="bg-card border-b border-edge px-5 py-3 text-sm flex items-center justify-between gap-3">
          <span className="text-muted">
            This looks like a fresh start on a device that had MathQuest before. Restore from a backup?
          </span>
          <div className="flex gap-2 shrink-0">
            <button
              className="underline underline-offset-4"
              onClick={() => {
                setOfferRestore(false)
                void clearInstalledFlag()
                useStore.getState().go('parent')
              }}
            >
              Restore
            </button>
            <button
              className="text-slate-500"
              onClick={() => {
                setOfferRestore(false)
                // Means "stop asking," not just "hide it this once" — without
                // this, any device already carrying the flag would show the
                // same offer again on the next empty-save load.
                void clearInstalledFlag()
              }}
            >
              Dismiss
            </button>
          </div>
        </div>
      )}
      {screen === 'home' && <Home />}
      {screen === 'daily-setup' && <DailySetup />}
      {screen === 'skills' && <SkillMap />}
      {screen === 'puzzle-setup' && <PuzzleSetup />}
      {screen === 'kenken-setup' && <KenKenSetup />}
      {screen === 'crossmath-setup' && <CrossMathSetup />}
      {screen === 'question' && <QuestionScreen />}
      {screen === 'summary' && <Summary />}
      {screen === 'vocab' && <Woerterbuch />}
      {screen === 'parent' && <Parent />}
    </>
  )
}
