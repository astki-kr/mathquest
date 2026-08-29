import { useState } from 'react'
import { SKILLS } from '../skills'
import { SkillRing } from '../components/SkillRing'
import { useStore } from '../store/useStore'

export function SkillMap() {
  const { save, go, startSession } = useStore()
  // 8 questions, or endless until they stop.
  const [endless, setEndless] = useState(false)

  // Weak skills stay closed until three other skills reach level 4.
  const strongEnough = SKILLS.filter((s) => !s.gated && save.skills[s.id].level >= 4).length
  const gateOpen = strongEnough >= 3

  return (
    <div className="max-w-2xl mx-auto px-5 py-6 space-y-4">
      <button className="text-muted text-sm py-2" onClick={() => go('home')}>
        ← Back
      </button>
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Skills</h1>
        <div className="flex rounded-xl border border-edge overflow-hidden text-sm">
          <button
            className={`px-3 py-2 ${endless ? 'text-muted' : 'bg-card font-semibold'}`}
            onClick={() => setEndless(false)}
          >
            8 questions
          </button>
          <button
            className={`px-3 py-2 ${endless ? 'bg-card font-semibold' : 'text-muted'}`}
            onClick={() => setEndless(true)}
          >
            Keep going
          </button>
        </div>
      </div>

      <div className="grid gap-3">
        {SKILLS.map((skill) => {
          const st = save.skills[skill.id]
          const locked = !!skill.gated && !gateOpen
          return (
            <button
              key={skill.id}
              className={`card p-4 flex items-center gap-4 text-left active:scale-[0.99] transition ${
                locked ? 'opacity-60' : ''
              }`}
              onClick={() => startSession('topic', endless ? 0 : 8, skill.id)}
            >
              <SkillRing level={st.level} progress={st.levelProgress} locked={locked} />
              <div className="min-w-0 flex-1">
                <div className="font-semibold">{skill.name_en}</div>
                <div className="text-sm text-muted truncate">
                  Level {st.level} of 10 · {skill.ladder[st.level - 1]}
                </div>
                {locked && (
                  <div className="text-xs text-slate-500 mt-1">
                    Opens up in mixed sessions once three skills reach level 4 — you can still practise it here.
                  </div>
                )}
              </div>
            </button>
          )
        })}
      </div>
    </div>
  )
}
