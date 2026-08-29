import type { Question, RNG, Skill } from '../types'
import { choicesFrom, lv, mkQuestion, twoChoice } from './helpers'

// The other weak area. Every question here shows its worked explanation on
// completion, right or wrong — this is where the learning actually happens.
export const ladder = [
  'Which is bigger?',
  'Guess my number — two clues',
  'Guess my number — three clues',
  'Odd one out',
  'Missing operator, one slot',
  'Missing operators, two slots',
  'Balance puzzles',
  'True or false about a set',
  'Logic grid (2×2)',
  'Multi-constraint number puzzles',
]

const VOCAB = ['gerade / ungerade', 'mehr als / weniger als']
const SLOW = 1.8

const OPS = [
  { sym: '+', f: (a: number, b: number) => a + b },
  { sym: '−', f: (a: number, b: number) => a - b },
  { sym: '×', f: (a: number, b: number) => a * b },
  { sym: '÷', f: (a: number, b: number) => (b !== 0 && a % b === 0 ? a / b : NaN) },
]

export function generate(level: number, rng: RNG): Question {
  const L = lv(level)
  const skillId = 'deduction'

  switch (L) {
    case 1: {
      const a = rng.int(3, 9) * rng.int(3, 9)
      let b = rng.int(3, 9) * rng.int(3, 9)
      if (b === a) b += rng.pick([-3, 5])
      const bigger = Math.max(a, b)
      return mkQuestion(
        {
          skillId, level: L, qType: 'which_bigger',
          prompt_en: `Which is bigger: ${a} or ${b}?`,
          prompt_de: `Was ist größer: ${a} oder ${b}?`,
          answer: bigger,
          answerType: 'choice',
          choices: twoChoice(a, b, rng),
          hint: `Compare the tens digits first.`,
          explanation: `${bigger} is bigger than ${Math.min(a, b)}, by ${Math.abs(a - b)}.`,
          vocabDe: VOCAB, thresholdMultiplier: SLOW,
        }, rng)
    }
    case 2: {
      const factor = rng.pick([3, 4, 5, 6])
      const lo = rng.int(10, 40)
      const hi = lo + rng.int(12, 20)
      const candidates: number[] = []
      for (let n = lo; n <= hi; n++) if (n % factor === 0) candidates.push(n)
      if (candidates.length < 2) return generate(L, rng)
      const answer = rng.pick(candidates)
      const other = candidates.find((c) => c !== answer)!
      return mkQuestion(
        {
          skillId, level: L, qType: 'guess_number_2clues',
          prompt_en: `I am thinking of a number. It is between ${lo} and ${hi}. It divides exactly by ${factor}. ${answer % 2 === 0 ? 'It is even' : 'It is odd'}. What is my number?`,
          prompt_de: `Ich denke an eine Zahl. Sie liegt zwischen ${lo} und ${hi}. Sie ist durch ${factor} teilbar. Sie ist ${answer % 2 === 0 ? 'gerade' : 'ungerade'}. Welche Zahl ist es?`,
          answer,
          answerType: 'choice',
          choices: twoChoice(answer, other, rng),
          hint: `List the multiples of ${factor} in that range first, then use the last clue.`,
          explanation: `Multiples of ${factor} between ${lo} and ${hi} are ${candidates.join(', ')}. Of those, ${answer} is the ${answer % 2 === 0 ? 'even' : 'odd'} one that fits.`,
          vocabDe: VOCAB, thresholdMultiplier: SLOW,
        }, rng)
    }
    case 3: {
      // Three clues, exactly one survivor — the spec's worked example shape.
      const factor = rng.pick([7, 6, 9])
      const lo = rng.int(30, 60)
      const hi = lo + 20
      const multiples: number[] = []
      for (let n = lo; n <= hi; n++) if (n % factor === 0) multiples.push(n)
      const odd = multiples.filter((m) => m % 2 === 1)
      const even = multiples.filter((m) => m % 2 === 0)
      const useOdd = odd.length === 1
      const pool = useOdd ? odd : even
      if (pool.length !== 1 || multiples.length < 2) return generate(L, rng)
      const answer = pool[0]
      return mkQuestion(
        {
          skillId, level: L, qType: 'guess_number_3clues',
          prompt_en: `I am thinking of a number. It is between ${lo} and ${hi}. It can be divided by ${factor}. It is ${useOdd ? 'odd' : 'even'}. What is my number?`,
          prompt_de: `Ich denke an eine Zahl. Sie liegt zwischen ${lo} und ${hi}. Sie ist durch ${factor} teilbar. Sie ist ${useOdd ? 'ungerade' : 'gerade'}. Welche Zahl ist es?`,
          answer,
          answerType: 'choice',
          choices: choicesFrom(answer, multiples.filter((m) => m !== answer), rng, 3),
          hint: `Write down the multiples of ${factor} in the range, then cross out the ones that fail a clue.`,
          explanation: `Multiples of ${factor} between ${lo} and ${hi} are ${multiples.join(' and ')}. ${answer} is the ${useOdd ? 'odd' : 'even'} one, so it is the answer.`,
          vocabDe: VOCAB, thresholdMultiplier: SLOW,
        }, rng)
    }
    case 4: {
      const base = rng.pick([3, 4, 5])
      const inSet = [base * 2, base * 3, base * 4]
      let odd = base * 3 + 1
      while (odd % base === 0) odd += 1
      return mkQuestion(
        {
          skillId, level: L, qType: 'odd_one_out',
          prompt_en: `Which is the odd one out?  ${rng.shuffle([...inSet, odd]).join(', ')}  (Three of them share something.)`,
          prompt_de: `Welche Zahl passt nicht dazu?  ${[...inSet, odd].join(', ')}  (Drei haben etwas gemeinsam.)`,
          answer: odd,
          answerType: 'choice',
          choices: choicesFrom(odd, inSet, rng),
          hint: `Try dividing each one by the same small number.`,
          explanation: `${inSet.join(', ')} all divide exactly by ${base}. ${odd} does not, so it is the odd one out.`,
          vocabDe: VOCAB, thresholdMultiplier: SLOW,
        }, rng)
    }
    case 5: {
      const a = rng.int(6, 24)
      const b = rng.int(2, 6)
      const op = rng.pick(OPS.filter((o) => Number.isFinite(o.f(a, b))))
      const result = op.f(a, b)
      return mkQuestion(
        {
          skillId, level: L, qType: 'missing_operator_1',
          prompt_en: `Fill in the sign:  ${a} ? ${b} = ${result}`,
          prompt_de: `Welches Zeichen fehlt?  ${a} ? ${b} = ${result}`,
          answer: op.sym,
          answerType: 'choice',
          choices: rng.shuffle(['+', '−', '×', '÷']),
          hint: `Is the answer bigger or smaller than ${a}? That rules out two of the signs straight away.`,
          explanation: `${a} ${op.sym} ${b} = ${result}. The other signs give ${OPS.filter((o) => o.sym !== op.sym).map((o) => `${o.sym} → ${Number.isFinite(o.f(a, b)) ? o.f(a, b) : 'not a whole number'}`).join(', ')}.`,
          vocabDe: VOCAB, thresholdMultiplier: SLOW,
        }, rng)
    }
    case 6: {
      // The spec's example: 12 ? 4 ? 3 = 9  →  ÷, ×
      const a = rng.pick([12, 16, 20, 24, 30, 36])
      const b = rng.pick([2, 3, 4])
      if (a % b !== 0) return generate(L, rng)
      const c = rng.int(2, 5)
      const result = (a / b) * c
      const correct = '÷, ×'
      return mkQuestion(
        {
          skillId, level: L, qType: 'missing_operator_2',
          prompt_en: `Fill in the signs:  ${a} ? ${b} ? ${c} = ${result}`,
          prompt_de: `Welche Zeichen fehlen?  ${a} ? ${b} ? ${c} = ${result}`,
          answer: correct,
          answerType: 'choice',
          choices: choicesFrom(correct, ['×, ÷', '+, ×', '−, ×', '÷, +'], rng),
          hint: `Work left to right. What would ${a} have to become before the second sign?`,
          explanation: `${a} ÷ ${b} = ${a / b}, then ${a / b} × ${c} = ${result}. So the signs are ÷ then ×.`,
          vocabDe: VOCAB, thresholdMultiplier: SLOW,
        }, rng)
    }
    case 7: {
      const tri = rng.int(3, 12)
      const sq = rng.int(3, 15)
      return mkQuestion(
        {
          skillId, level: L, qType: 'balance_puzzle',
          prompt_en: `▲ + ▲ = ${tri * 2},  ▲ + ■ = ${tri + sq}.  What is ■?`,
          prompt_de: `▲ + ▲ = ${tri * 2},  ▲ + ■ = ${tri + sq}.  Wie viel ist ■?`,
          answer: sq,
          hint: `The first line tells you what one ▲ is worth. Put that into the second line.`,
          explanation: `Two ▲ make ${tri * 2}, so one ▲ is ${tri}. Then ${tri} + ■ = ${tri + sq}, so ■ = ${sq}.`,
          vocabDe: VOCAB, thresholdMultiplier: SLOW,
        }, rng)
    }
    case 8: {
      const values = rng.shuffle(Array.from({ length: 5 }, () => rng.int(4, 60)))
      const claims = [
        { text: `All of them are even`, truth: values.every((v) => v % 2 === 0) },
        { text: `At least one is bigger than 40`, truth: values.some((v) => v > 40) },
        { text: `They add up to more than 100`, truth: values.reduce((a, b) => a + b, 0) > 100 },
        { text: `The smallest one is under 10`, truth: Math.min(...values) < 10 },
      ]
      const claim = rng.pick(claims)
      return mkQuestion(
        {
          skillId, level: L, qType: 'true_false_set',
          prompt_en: `Look at these numbers: ${values.join(', ')}.  True or false — "${claim.text}"?`,
          prompt_de: `Sieh dir diese Zahlen an: ${values.join(', ')}.  Richtig oder falsch — "${claim.text}"?`,
          answer: claim.truth ? 'True' : 'False',
          answerType: 'choice',
          choices: rng.shuffle(['True', 'False']),
          hint: `To disprove an "all" claim you only need one counterexample.`,
          explanation: `The numbers are ${values.join(', ')} (total ${values.reduce((a, b) => a + b, 0)}, smallest ${Math.min(...values)}, largest ${Math.max(...values)}). The claim "${claim.text}" is ${claim.truth ? 'true' : 'false'}.`,
          vocabDe: VOCAB, thresholdMultiplier: SLOW,
        }, rng)
    }
    case 9: {
      // 2x2 grid: two people, two numbers, one clue fixes the assignment.
      const [p1, p2] = rng.sample(['Ana', 'Ben', 'Mia', 'Leo'], 2)
      const nums = rng.sample([12, 15, 18, 21, 24, 27], 2).sort((a, b) => a - b)
      const p1HasBigger = rng.bool()
      const p1Num = p1HasBigger ? nums[1] : nums[0]
      const p2Num = p1HasBigger ? nums[0] : nums[1]
      return mkQuestion(
        {
          skillId, level: L, qType: 'logic_grid_2x2',
          prompt_en: `${p1} and ${p2} each have one of these numbers: ${nums[0]} and ${nums[1]}. ${p1} has ${p1HasBigger ? 'more' : 'fewer'} than ${p2}. What number does ${p2} have?`,
          prompt_de: `${p1} und ${p2} haben je eine dieser Zahlen: ${nums[0]} und ${nums[1]}. ${p1} hat ${p1HasBigger ? 'mehr' : 'weniger'} als ${p2}. Welche Zahl hat ${p2}?`,
          answer: p2Num,
          answerType: 'choice',
          choices: rng.shuffle(nums.map(String)),
          hint: `There are only two ways round. Try one and see if the clue holds.`,
          explanation: `${p1} has ${p1HasBigger ? 'more' : 'fewer'}, so ${p1} takes ${p1Num} and ${p2} takes ${p2Num}. Swapping them would break the clue.`,
          vocabDe: VOCAB, thresholdMultiplier: SLOW,
        }, rng)
    }
    default: {
      // Multi-constraint: digit sum + parity + range pins one number.
      const lo = rng.int(20, 60)
      const hi = lo + 30
      const digitSum = rng.int(6, 12)
      const matches: number[] = []
      for (let n = lo; n <= hi; n++) {
        const ds = String(n).split('').reduce((a, d) => a + Number(d), 0)
        if (ds === digitSum && n % 3 === 0) matches.push(n)
      }
      if (matches.length === 0) return generate(L, rng)
      const answer = matches[0]
      const rest = matches.slice(1)
      if (rest.length > 0) {
        // Add a parity clue to cut it down to exactly one.
        const same = matches.filter((m) => m % 2 === answer % 2)
        if (same.length > 1) return generate(L, rng)
      }
      return mkQuestion(
        {
          skillId, level: L, qType: 'multi_constraint',
          prompt_en: `I am thinking of a number between ${lo} and ${hi}. Its digits add up to ${digitSum}. It divides exactly by 3. It is ${answer % 2 === 0 ? 'even' : 'odd'}. What is my number?`,
          prompt_de: `Ich denke an eine Zahl zwischen ${lo} und ${hi}. Ihre Ziffern ergeben zusammen ${digitSum}. Sie ist durch 3 teilbar. Sie ist ${answer % 2 === 0 ? 'gerade' : 'ungerade'}. Welche Zahl ist es?`,
          answer,
          hint: `Start with the digit-sum clue — it narrows things down fastest.`,
          explanation: `Numbers between ${lo} and ${hi} whose digits add to ${digitSum} and divide by 3: ${matches.join(', ')}. The ${answer % 2 === 0 ? 'even' : 'odd'} one is ${answer}. (A number divides by 3 exactly when its digits add to a multiple of 3.)`,
          vocabDe: ['die Ziffer', 'gerade / ungerade'], thresholdMultiplier: SLOW,
        }, rng)
    }
  }
}

export const skill: Skill = {
  id: 'deduction',
  name_en: 'Logic & Deduction',
  name_de: 'Logik und Schlussfolgern',
  kind: 'weak',
  ladder,
  generate,
  gated: true,
}
