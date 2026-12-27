import { useEffect, useMemo, useRef, useState } from 'react'
import { AnswerField } from '../components/AnswerField'
import { ChoiceGrid } from '../components/ChoiceGrid'
import { GlossaryCard } from '../components/GlossaryCard'
import { Keypad } from '../components/Keypad'
import { KenKenGrid, KenKenSolution } from '../components/KenKenGrid'
import { CrossMathGrid, CrossMathSolution } from '../components/CrossMathGrid'
import { Scaffold } from '../components/Scaffold'
import { getSkill } from '../skills'
import { useStore } from '../store/useStore'

export function QuestionScreen() {
  const {
    served, phase, attempt, clueOpen, lastXp, levelUp, reserved,
    answer, advance, showClue, acknowledgeGlossary, endEarly, engine, save,
  } = useStore()

  const [value, setValue] = useState('')
  const submitRef = useRef<(v: string) => void>(() => {})
  const valueRef = useRef('')
  valueRef.current = value
  const [tried, setTried] = useState<string[]>([])
  const [scaffoldVisible, setScaffoldVisible] = useState(false)

  const q = served?.question
  const lang = served?.lang ?? 'en'
  const prompt = q ? (lang === 'de' ? q.prompt_de : q.prompt_en) : ''

  // Levels 3-5 of word problems fade the scaffold out: always shown, then on
  // request or after a pause, then not at all.
  const scaffoldMode = useMemo(() => {
    if (!q?.steps) return 'none' as const
    if (q.level <= 3) return 'always' as const
    if (q.level === 4) return 'delayed' as const
    return 'none' as const
  }, [q])

  useEffect(() => {
    setValue('')
    setTried([])
    setScaffoldVisible(scaffoldMode === 'always')
    if (scaffoldMode !== 'delayed') return
    const t = setTimeout(() => setScaffoldVisible(true), 10_000)
    return () => clearTimeout(t)
  }, [q?.id, scaffoldMode])

  useEffect(() => {
    // KenKen and CrossMath have their own number pad and cell selection; a
    // physical keyboard typing into the generic field here would just fight it.
    if (!q || q.answerType === 'choice' || q.answerType === 'grid' || q.answerType === 'crossmath') return
    if (phase !== 'asking' && phase !== 'hint') return
    const allowed = q.answerType === 'text' ? /^[0-9./r -]$/i : /^[0-9.-]$/

    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      // The word-problem scaffold has its own boxes. Typing into one of those
      // must not also land in the main answer field.
      const el = e.target as HTMLElement | null
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return
      if (e.key === 'Backspace') {
        e.preventDefault()
        setValue((v) => v.slice(0, -1))
      } else if (e.key === 'Enter') {
        e.preventDefault()
        // Read through a ref rather than a state updater: React may call an
        // updater twice, and submitting twice would burn an attempt.
        if (valueRef.current.trim()) submitRef.current(valueRef.current)
      } else if (e.key.length === 1 && allowed.test(e.key)) {
        e.preventDefault()
        setValue((v) => v + e.key)
      }
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [q?.id, q?.answerType, phase])

  if (!served || !q) return null

  if (phase === 'glossary') {
    return <GlossaryCard terms={served.introduceTerms} onContinue={acknowledgeGlossary} />
  }

  const answering = phase === 'asking' || phase === 'hint'
  const total = engine?.plannedLength ?? 0
  const isTopic = engine?.config.mode === 'topic'
  // A pinned level (a free-play size choice, e.g. "give me a 6x6 KenKen")
  // should show as itself here, not the learner's stored adaptive level for
  // that skill — those can genuinely differ, and showing the wrong one would
  // read as "why does it say level 2 when I picked the hard grid?"
  const skillLevel = engine?.config.pinnedLevel ?? save.skills[q.skillId]?.level ?? q.level

  const submit = (v: string) => {
    if (!v.trim()) return
    if (q.answerType === 'choice') setTried((t) => [...t, v])
    answer(v)
    setValue('')
  }
  submitRef.current = submit

  return (
    // `min-h-[100dvh]`, not `min-h-screen` (100vh): on mobile Safari, 100vh
    // includes the area behind the collapsible address bar, so the page was
    // always taller than what was actually visible — dvh tracks the real
    // visible viewport instead.
    <div className="max-w-2xl mx-auto px-5 py-4 flex flex-col min-h-[100dvh]">
      <header className="flex items-center justify-between text-sm text-muted mb-3">
        <button onClick={endEarly} className="py-2 pr-3">
          ← Finish
        </button>
        <div className="flex items-center gap-2">
          <span>{getSkill(q.skillId).name_en}</span>
          <span
            className={`text-[10px] font-bold px-2 py-1 rounded-full ${
              lang === 'de' ? 'bg-accent2/20 text-accent2' : 'bg-edge/60 text-muted'
            }`}
          >
            {lang.toUpperCase()}
          </span>
        </div>
        <span>{total > 0 ? `${served.position} / ${total}` : served.position}</span>
      </header>

      {isTopic && (
        <div className="mb-3">
          <div className="flex items-baseline justify-between text-sm">
            <span className="font-medium">
              {getSkill(q.skillId).name_en} — Level {skillLevel} of 10
            </span>
            <span className="text-muted text-xs truncate ml-3">
              {getSkill(q.skillId).ladder[skillLevel - 1]}
            </span>
          </div>
          <div className="mt-1.5 flex gap-1">
            {Array.from({ length: 10 }, (_, i) => (
              <div
                key={i}
                className={`h-1.5 flex-1 rounded-full ${
                  i < skillLevel ? 'bg-accent2' : 'bg-edge'
                }`}
              />
            ))}
          </div>
        </div>
      )}

      {/*
        Deliberately NOT flex-1 + justify-center: that grew this block to
        fill all remaining space and centred a short question inside it,
        which on a phone meant two large empty gaps padding out "What is
        7 + 8?" and pushing the keypad below the fold — exactly what forced
        scrolling just to reach the answer controls. This should take only
        the height its own content needs; the page as a whole still reaches
        a full screen via min-h on the outer container, so a longer question
        (with a hint, scaffold or choices) still has room to grow without the
        footer jumping around.
      */}
      <div className="flex flex-col gap-3 py-1">
        <p className="text-2xl sm:text-3xl leading-snug font-medium animate-rise" key={q.id + lang}>
          {prompt}
        </p>

        {q.steps && scaffoldVisible && answering && <Scaffold steps={q.steps} lang={lang} />}

        {clueOpen && q.hint && answering && (
          <div className="card p-4 bg-surface border-accent2/30 animate-rise">
            <div className="text-xs uppercase tracking-wide text-accent2 mb-1">Clue</div>
            <p className="text-slate-200">{q.hint}</p>
          </div>
        )}

        {q.answerType !== 'choice' && q.answerType !== 'grid' && q.answerType !== 'crossmath' && answering && (
          <AnswerField
            value={value}
            placeholder={lang === 'de' ? 'Deine Antwort' : 'Your answer'}
          />
        )}

        {phase === 'correct' && <CorrectPanel xp={lastXp} levelUp={levelUp} explanation={q.explanation} />}

        {phase === 'explain' && (
          <div className="card p-5 bg-surface border-soft/30 animate-rise space-y-2">
            {reserved ? (
              <>
                <div className="text-soft font-semibold">Let's try that one in English.</div>
                <p className="text-slate-300 text-sm">
                  That was a word question, not a maths one — the same problem is coming straight back.
                </p>
              </>
            ) : (
              <>
                <div className="text-soft font-semibold">Let's work it through.</div>
                <p className="text-slate-200">{q.explanation}</p>
                {q.grid ? (
                  <KenKenSolution puzzle={q.grid} solution={String(q.answer)} />
                ) : q.crossmath ? (
                  <CrossMathSolution puzzle={q.crossmath} solution={String(q.answer)} />
                ) : (
                  <p className="text-sm text-muted pt-1">The answer was {String(q.answer)}.</p>
                )}
              </>
            )}
          </div>
        )}
      </div>

      <div className="mt-3 pb-3 space-y-2">
        {answering && (
          <>
            {!clueOpen && q.hint && (
              <button className="w-full text-center text-accent2 py-2 font-medium" onClick={showClue}>
                Give me a clue
              </button>
            )}
            {scaffoldMode === 'delayed' && !scaffoldVisible && (
              <button className="w-full text-center text-muted text-sm py-1" onClick={() => setScaffoldVisible(true)}>
                Break it into steps
              </button>
            )}
            {phase === 'hint' && (
              <div className="text-center text-soft font-medium">
                {attempt === 2 ? 'Almost — have another go.' : ''}
              </div>
            )}
            {q.answerType === 'choice' && q.choices ? (
              <ChoiceGrid choices={q.choices} onPick={submit} tried={tried} />
            ) : q.answerType === 'grid' && q.grid ? (
              <KenKenGrid puzzle={q.grid} onSubmit={submit} resetKey={q.id} />
            ) : q.answerType === 'crossmath' && q.crossmath ? (
              <CrossMathGrid puzzle={q.crossmath} onSubmit={submit} resetKey={q.id} />
            ) : (
              <Keypad
                value={value}
                onChange={setValue}
                onSubmit={() => submit(value)}
                extraKeys={q.answerType === 'text' ? ['/', 'r', '.', ' '] : ['.']}
              />
            )}
          </>
        )}

        {(phase === 'correct' || phase === 'explain') && (
          <button className="btn-primary w-full" onClick={advance}>
            {reserved ? 'Try it in English' : 'Next'}
          </button>
        )}
      </div>
    </div>
  )
}

function CorrectPanel({
  xp,
  levelUp,
  explanation,
}: {
  xp: number
  levelUp: { skillId: string; to: number } | null
  explanation: string
}) {
  return (
    <div className="space-y-3">
      <div className="card p-5 bg-accent/10 border-accent/40 animate-pop relative">
        <div className="flex items-center justify-between">
          <span className="text-accent text-xl font-bold">Right.</span>
          {xp > 0 && <span className="text-accent font-semibold animate-float">+{xp} XP</span>}
        </div>
        <p className="text-slate-300 text-sm mt-2">{explanation}</p>
      </div>
      {levelUp && (
        <div className="card p-5 bg-accent2/10 border-accent2/40 animate-pop">
          <div className="text-accent2 font-bold text-lg">
            {getSkill(levelUp.skillId).name_en} — Level {levelUp.to}
          </div>
          <p className="text-slate-300 text-sm mt-1">That one moved you up a level.</p>
        </div>
      )}
    </div>
  )
}
