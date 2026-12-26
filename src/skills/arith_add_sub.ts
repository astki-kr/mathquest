import type { Question, RNG, Skill } from '../types'
import { choicesFrom, lv, mkQuestion } from './helpers'

export const ladder = [
  '3-digit addition, no carry',
  '3-digit addition, with carry',
  '3-digit subtraction, with borrow',
  '4-digit addition',
  '4-digit subtraction',
  'Missing addend, 4-digit',
  'Three numbers, mixed signs (4-digit)',
  '5-digit addition and subtraction',
  'Three numbers, mixed signs (5-digit)',
  '5-digit, up to 99,999, with order of operations',
]

const VOCAB_ADD = ['plus / minus', 'die Summe']
const VOCAB_SUB = ['plus / minus', 'die Differenz']

/** True once a number has enough digits that "count up" stops being the natural mental move. */
const isBig = (n: number) => n >= 1000

export function generate(level: number, rng: RNG): Question {
  const L = lv(level)
  const skillId = 'arith_add_sub'

  const add = (a: number, b: number, qType: string) => {
    // Splitting a number into "everything but the last digit" and "the last
    // digit" sums correctly regardless of how many digits it has, so this
    // generalises cleanly from 3-digit to 5-digit without a separate branch.
    const aRest = Math.floor(a / 10) * 10
    const bRest = Math.floor(b / 10) * 10
    return mkQuestion(
      {
        skillId,
        level: L,
        qType,
        prompt_en: `What is ${a} + ${b}?`,
        prompt_de: `Wie viel ist ${a} + ${b}?`,
        answer: a + b,
        hint: `Add everything except the last digit first, then add the last digits.`,
        explanation: `${a} + ${b} = ${a + b}. ${aRest} + ${bRest} = ${aRest + bRest}, and ${a % 10} + ${b % 10} = ${(a % 10) + (b % 10)}.`,
        vocabDe: VOCAB_ADD,
      },
      rng,
    )
  }

  const sub = (a: number, b: number, qType: string) => {
    const bigGap = isBig(a) || isBig(b)
    return mkQuestion(
      {
        skillId,
        level: L,
        qType,
        prompt_en: `What is ${a} − ${b}?`,
        prompt_de: `Wie viel ist ${a} − ${b}?`,
        answer: a - b,
        hint: bigGap
          ? `Subtract column by column from the right, borrowing from the next column whenever you need to.`
          : `Try counting up from ${b} to ${a} instead — it is often easier than taking away.`,
        explanation: bigGap
          ? `${a} − ${b} = ${a - b}. Work from the right: subtract the ones, then the tens, then the hundreds and beyond, borrowing from the next column whenever the top digit is smaller.`
          : `${a} − ${b} = ${a - b}. Counting up from ${b}: to ${Math.ceil(b / 10) * 10} is ${Math.ceil(b / 10) * 10 - b}, then on to ${a}.`,
        vocabDe: VOCAB_SUB,
      },
      rng,
    )
  }

  switch (L) {
    case 1: {
      // 3-digit, no carry anywhere: every matching pair of digits sums under 10.
      const aH = rng.int(1, 8)
      const bH = rng.int(1, 9 - aH)
      const aT = rng.int(0, 8)
      const bT = rng.int(0, 9 - aT)
      const aO = rng.int(0, 8)
      const bO = rng.int(0, 9 - aO)
      return add(aH * 100 + aT * 10 + aO, bH * 100 + bT * 10 + bO, 'add_3digit_nocarry')
    }
    case 2: {
      // 3-digit, with carry: force the ones digits to spill into the tens.
      const aO = rng.int(5, 9)
      const bO = rng.int(10 - aO, 9)
      const aH = rng.int(1, 8)
      const bH = rng.int(1, 9 - aH)
      return add(aH * 100 + rng.int(0, 9) * 10 + aO, bH * 100 + rng.int(0, 9) * 10 + bO, 'add_3digit_carry')
    }
    case 3: {
      // 3-digit subtraction with a forced borrow: the hundreds digit alone
      // guarantees a > b, so the ones and tens digits are free to force the
      // actual borrowing step.
      const aO = rng.int(0, 4)
      const bO = rng.int(aO + 1, 9)
      const aH = rng.int(2, 9)
      const bH = rng.int(1, aH - 1)
      return sub(aH * 100 + rng.int(0, 9) * 10 + aO, bH * 100 + rng.int(0, 9) * 10 + bO, 'sub_3digit_borrow')
    }
    case 4:
      return add(rng.int(1200, 8900), rng.int(1200, 8900), 'add_4digit')
    case 5: {
      const b = rng.int(1200, 4800)
      return sub(rng.int(b + 400, 9900), b, 'sub_4digit')
    }
    case 6: {
      const total = rng.int(1000, 9999)
      const known = rng.int(150, total - 100)
      const plus = rng.bool()
      return mkQuestion(
        {
          skillId,
          level: L,
          qType: plus ? 'missing_addend' : 'missing_subtrahend',
          prompt_en: plus
            ? `${known} + ? = ${total}. What is the missing number?`
            : `${total} − ? = ${known}. What is the missing number?`,
          prompt_de: plus
            ? `${known} + ? = ${total}. Welche Zahl fehlt?`
            : `${total} − ? = ${known}. Welche Zahl fehlt?`,
          answer: total - known,
          hint: `Adding and subtracting undo each other. Work out ${total} − ${known}.`,
          explanation: `${total} − ${known} = ${total - known}. Check: ${known} + ${total - known} = ${total}.`,
          vocabDe: VOCAB_ADD,
        },
        rng,
      )
    }
    case 7: {
      const a = rng.int(1000, 6000)
      const b = rng.int(500, 3000)
      const c = rng.int(200, 1500)
      const answer = a + b - c
      return mkQuestion(
        {
          skillId,
          level: L,
          qType: 'add_sub_chain_4digit',
          prompt_en: `What is ${a} + ${b} − ${c}?`,
          prompt_de: `Wie viel ist ${a} + ${b} − ${c}?`,
          answer,
          hint: `Work left to right, or add ${a} and ${b} first and then take ${c} away.`,
          explanation: `${a} + ${b} = ${a + b}, then ${a + b} − ${c} = ${answer}.`,
          vocabDe: VOCAB_ADD,
        },
        rng,
      )
    }
    case 8: {
      const big = rng.int(10000, 99999)
      const small = rng.int(100, 9000)
      return rng.bool() ? add(big, small, 'add_5digit') : sub(big, small, 'sub_5digit')
    }
    case 9: {
      const a = rng.int(10000, 60000)
      const b = rng.int(2000, 20000)
      const c = rng.int(500, 5000)
      const answer = a + b - c
      return mkQuestion(
        {
          skillId,
          level: L,
          qType: 'add_sub_chain_5digit',
          prompt_en: `What is ${a} + ${b} − ${c}?`,
          prompt_de: `Wie viel ist ${a} + ${b} − ${c}?`,
          answer,
          hint: `Work left to right, or add ${a} and ${b} first and then take ${c} away.`,
          explanation: `${a} + ${b} = ${a + b}, then ${a + b} − ${c} = ${answer}.`,
          vocabDe: VOCAB_ADD,
        },
        rng,
      )
    }
    default: {
      // The headline number: a genuine 5-digit value, up to 99,999.
      const a = rng.int(10000, 99999)
      const b = rng.int(1000, 9000)
      const c = rng.int(2, 9)
      const d = rng.int(2, 9)
      const answer = a - b + c * d
      return mkQuestion(
        {
          skillId,
          level: L,
          qType: 'add_sub_order_ops',
          prompt_en: `What is ${a} − ${b} + ${c} × ${d}?`,
          prompt_de: `Wie viel ist ${a} − ${b} + ${c} × ${d}?`,
          answer,
          answerType: 'choice',
          choices: choicesFrom(answer, [(a - b + c) * d, a - b + c + d, answer + 10, answer - 10], rng),
          hint: `Do the multiplication first, then work through the adding and subtracting.`,
          explanation: `${c} × ${d} = ${c * d}. Then ${a} − ${b} = ${a - b}, and ${a - b} + ${c * d} = ${answer}.`,
          vocabDe: VOCAB_ADD,
        },
        rng,
      )
    }
  }
}

export const skill: Skill = {
  id: 'arith_add_sub',
  name_en: 'Addition & Subtraction',
  name_de: 'Addition und Subtraktion',
  kind: 'strength',
  ladder,
  generate,
}
