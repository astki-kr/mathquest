// Guardrail rate sweep: `npx vite-node src/engine/sweep.ts`. Not shipped.
import { sweep } from './simulate'

const s = sweep(25, 12, 500, [3, 8])
const pct = (n: number) => `${((n / s.sessions) * 100).toFixed(3)}%`
console.log('sessions simulated      ', s.sessions)
console.log('three consecutive misses', s.threeMiss, pct(s.threeMiss))
console.log('did not end on a win    ', s.notEndedOnWin, pct(s.notEndedOnWin))
console.log('below the 70% floor     ', s.belowFloor, pct(s.belowFloor))
console.log('structural rule breaks  ', s.structuralBreaks)
console.log('taught accuracy         ', s.taughtAccuracy.toFixed(3))
console.log('overall accuracy        ', s.overallAccuracy.toFixed(3))
