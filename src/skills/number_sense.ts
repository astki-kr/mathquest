import type { Question, RNG, Skill } from '../types'
import { choicesFrom, lv, mkQuestion } from './helpers'

export const ladder = [
  'Round to the nearest 10',
  'Round to the nearest 100',
  'Round 3-digit numbers to 10 or 100',
  'Place value: what is this digit worth?',
  'Round to the nearest 1000',
  'Compare and order numbers',
  'Round decimals to the nearest whole',
  'Round to 1 decimal place',
  'Which rounding gives this answer?',
  'Rounding inside a calculation',
]

const VOCAB = ['runden / gerundet', 'die Ziffer']

function roundTo(n: number, to: number): number {
  return Math.round(n / to) * to
}

export function generate(level: number, rng: RNG): Question {
  const L = lv(level)
  const skillId = 'number_sense'

  const roundQ = (n: number, to: number, qType: string) => {
    const answer = roundTo(n, to)
    const label = to === 1 ? 'whole number' : to.toString()
    return mkQuestion(
      {
        skillId,
        level: L,
        qType,
        prompt_en: `Round ${n} to the nearest ${label}.`,
        prompt_de: `Runde ${n} auf ${to === 1 ? 'die ganze Zahl' : `den nächsten Zehner-Schritt von ${to}`}.`,
        answer,
        hint: `Look at the digit just to the right of where you are rounding. 5 or more rounds up.`,
        explanation: `${n} sits between ${Math.floor(n / to) * to} and ${Math.floor(n / to) * to + to}. It is closer to ${answer}.`,
        vocabDe: VOCAB,
      },
      rng,
    )
  }

  switch (L) {
    case 1:
      return roundQ(rng.int(11, 99), 10, 'round_10')
    case 2:
      return roundQ(rng.int(110, 990), 100, 'round_100')
    case 3:
      return roundQ(rng.int(105, 995), rng.pick([10, 100]), 'round_10_100')
    case 4: {
      const n = rng.int(1000, 99999)
      const digits = String(n).split('').map(Number)
      const idx = rng.int(0, digits.length - 1)
      const place = 10 ** (digits.length - 1 - idx)
      const answer = digits[idx] * place
      const names = ['ones', 'tens', 'hundreds', 'thousands', 'ten thousands']
      return mkQuestion(
        {
          skillId,
          level: L,
          qType: 'place_value',
          prompt_en: `In the number ${n}, what is the digit ${digits[idx]} worth? (It is the ${
            ['first', 'second', 'third', 'fourth', 'fifth'][idx]
          } digit from the left.)`,
          prompt_de: `Was ist die Ziffer ${digits[idx]} in der Zahl ${n} wert? (Es ist die ${idx + 1}. Ziffer von links.)`,
          answer,
          hint: `Count the places from the right: ones, tens, hundreds, thousands.`,
          explanation: `That digit sits in the ${names[digits.length - 1 - idx]} place, so it is worth ${digits[idx]} × ${place} = ${answer}.`,
          vocabDe: VOCAB,
        },
        rng,
      )
    }
    case 5:
      return roundQ(rng.int(1100, 99900), 1000, 'round_1000')
    case 6: {
      const nums = rng.sample([rng.int(1000, 9999), rng.int(1000, 9999), rng.int(1000, 9999), rng.int(1000, 9999)], 4)
      const sorted = nums.slice().sort((a, b) => b - a)
      return mkQuestion(
        {
          skillId,
          level: L,
          qType: 'compare_numbers',
          prompt_en: `Which of these is the largest?  ${nums.join(', ')}`,
          prompt_de: `Welche dieser Zahlen ist die größte?  ${nums.join(', ')}`,
          answer: sorted[0],
          answerType: 'choice',
          choices: rng.shuffle(nums.map(String)),
          hint: `Compare the leftmost digits first. If they match, move one place right.`,
          explanation: `Reading from the left, ${sorted[0]} has the biggest value in the highest place, so it is the largest. In order: ${sorted.join(' > ')}.`,
          vocabDe: VOCAB,
        },
        rng,
      )
    }
    case 7: {
      const whole = rng.int(3, 89)
      const dec = rng.int(1, 9) / 10
      const n = Number((whole + dec).toFixed(1))
      return roundQ(n, 1, 'round_decimal_whole')
    }
    case 8: {
      const n = Number((rng.int(2, 60) + rng.int(1, 99) / 100).toFixed(2))
      const answer = Number(n.toFixed(1))
      return mkQuestion(
        {
          skillId,
          level: L,
          qType: 'round_1dp',
          prompt_en: `Round ${n} to 1 decimal place.`,
          prompt_de: `Runde ${n} auf eine Nachkommastelle.`,
          answer,
          hint: `Look at the second decimal digit. 5 or more rounds the first one up.`,
          explanation: `The second decimal digit is ${String(n).split('.')[1]?.[1] ?? 0}, so ${n} rounds to ${answer}.`,
          vocabDe: VOCAB,
        },
        rng,
      )
    }
    case 9: {
      const rounded = rng.int(3, 9) * 100
      const candidates = [rounded - 60, rounded - 40, rounded + 40, rounded + 60].map((n) => n + rng.int(-4, 4))
      const correct = candidates.find((c) => roundTo(c, 100) === rounded) ?? rounded + 10
      return mkQuestion(
        {
          skillId,
          level: L,
          qType: 'which_rounds_to',
          prompt_en: `Which of these numbers rounds to ${rounded} when rounded to the nearest 100?`,
          prompt_de: `Welche dieser Zahlen wird zu ${rounded}, wenn man auf Hunderter rundet?`,
          answer: correct,
          answerType: 'choice',
          choices: choicesFrom(correct, candidates.filter((c) => roundTo(c, 100) !== rounded), rng),
          hint: `A number rounds to ${rounded} if it is within 50 of it.`,
          explanation: `${correct} is between ${rounded - 50} and ${rounded + 50}, so it rounds to ${rounded}. The others fall outside that band.`,
          vocabDe: VOCAB,
        },
        rng,
      )
    }
    default: {
      const a = rng.int(180, 940)
      const b = rng.int(180, 940)
      const answer = roundTo(a, 100) + roundTo(b, 100)
      return mkQuestion(
        {
          skillId,
          level: L,
          qType: 'round_then_add',
          prompt_en: `Round ${a} and ${b} to the nearest 100, then add them. What do you get?`,
          prompt_de: `Runde ${a} und ${b} auf Hunderter und addiere sie. Was kommt heraus?`,
          answer,
          hint: `Round each one separately first — do not add before rounding.`,
          explanation: `${a} rounds to ${roundTo(a, 100)} and ${b} rounds to ${roundTo(b, 100)}. Together that is ${answer}. (The exact total is ${a + b}.)`,
          vocabDe: VOCAB,
        },
        rng,
      )
    }
  }
}

export const skill: Skill = {
  id: 'number_sense',
  name_en: 'Rounding & Place Value',
  name_de: 'Runden und Stellenwert',
  kind: 'core',
  ladder,
  generate,
}
