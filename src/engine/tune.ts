// Tuning harness: `npx vite-node src/engine/tune.ts`. Not shipped in the app.
import { SKILL_IDS } from '../skills'
import { makeLearner, simulate } from './simulate'

// Same seed as the simulation test, so the numbers here are the numbers there.
let seed = 20260829 >>> 0
Math.random = () => {
  seed = (seed + 0x6d2b79f5) >>> 0
  let t = seed
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

const runs = Array.from({ length: 40 }, (_, i) => simulate(makeLearner(i * 977 + 13), 500))
const acc = runs.map((r) => r.firstTryAccuracy)
const exp = runs.map((r) => r.experiencedAccuracy)
const worstSession = Math.min(...runs.flatMap((r) => r.sessions.map((s) => s.accuracy)))
const maxMiss = Math.max(...runs.flatMap((r) => r.sessions.map((s) => s.maxConsecutiveMisses)))
const notWin = runs.flatMap((r) => r.sessions).filter((s) => !s.endedOnWin).length
const notMastered = runs.flatMap((r) => r.sessions).filter((s) => !s.endedAtMastered).length

const drift: number[] = []
const err: number[] = []
for (let i = 0; i < runs.length; i++) {
  const learner = makeLearner(i * 977 + 13)
  for (const id of SKILL_IDS) {
    const st = runs[i].save.skills[id]
    if (st.totalSeen >= 8) {
      drift.push(st.level)
      err.push(st.level - learner.ability[id])
    }
  }
}

const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length
console.log('first-try accuracy   ', mean(acc).toFixed(3), '  min', Math.min(...acc).toFixed(3), 'max', Math.max(...acc).toFixed(3))
console.log('experienced accuracy ', mean(exp).toFixed(3))
const taught = runs.flatMap((r) => r.sessions.flatMap((s) => s.answers)).filter((a) => ['confidence', 'stretch', 'due', 'strength'].includes(a.bucket))
console.log('taught-question acc  ', (taught.reduce((s, a) => s + (a.firstTryCorrect ? 1 : a.eventual ? 0.5 : 0), 0) / taught.length).toFixed(3), ` (${taught.length} of ${runs.flatMap((r) => r.sessions.flatMap((s) => s.answers)).length})`)
console.log('worst session accuracy', worstSession.toFixed(3))
console.log('max consecutive misses', maxMiss)
console.log('sessions not ending on a win  ', notWin, '/', runs.flatMap((r) => r.sessions).length)
console.log('sessions not ending at mastered', notMastered)
console.log('mean settled level', mean(drift).toFixed(2))
console.log('mean (level - ability)', mean(err).toFixed(2), ' mean |error|', mean(err.map(Math.abs)).toFixed(2), ' max |error|', Math.max(...err.map(Math.abs)).toFixed(2))

// Level vs ability, per run.
for (const r of runs.slice(0, 3)) {
  const rows = SKILL_IDS.filter((id) => r.save.skills[id].totalSeen >= 8).map((id) => `${id}:${r.save.skills[id].level}`)
  console.log('  levels:', rows.join(' '))
}
