import type { Question, RNG, Skill } from '../types'
import { choicesFrom, lv, mkQuestion } from './helpers'

export const ladder = [
  'Within 20',
  '2-digit + 1-digit',
  '2-digit + 2-digit, no carry',
  '2-digit + 2-digit, with carry',
  '2-digit − 2-digit, with borrow',
  '3-digit addition',
  '3-digit subtraction',
  'Missing addend, up to 4-digit',
  'Three numbers, mixed signs',
  '5-digit, up to 99,999, with order of operations',
]

const VOCAB_ADD = ['plus / minus', 'die Summe']
const VOCAB_SUB = ['plus / minus', 'die Differenz']

export function generate(level: number, rng: RNG): Question {
  const L = lv(level)
  const skillId = 'arith_add_sub'

  const add = (a: number, b: number, qType: string) =>
    mkQuestion(
      {
        skillId,
        level: L,
        qType,
        prompt_en: `What is ${a} + ${b}?`,
        prompt_de: `Wie viel ist ${a} + ${b}?`,
        answer: a + b,
        hint: `Add the tens first, then the ones.`,
        explanation: `${a} + ${b} = ${a + b}. Tens: ${Math.floor(a / 10) * 10} + ${Math.floor(b / 10) * 10} = ${Math.floor(a / 10) * 10 + Math.floor(b / 10) * 10}. Ones: ${a % 10} + ${b % 10} = ${(a % 10) + (b % 10)}.`,
        vocabDe: VOCAB_ADD,
      },
      rng,
    )

  const sub = (a: number, b: number, qType: string) =>
    mkQuestion(
      {
        skillId,
        level: L,
        qType,
        prompt_en: `What is ${a} − ${b}?`,
        prompt_de: `Wie viel ist ${a} − ${b}?`,
        answer: a - b,
        hint: `Try counting up from ${b} to ${a} instead — it is often easier than taking away.`,
        explanation: `${a} − ${b} = ${a - b}. Counting up from ${b}: to ${Math.ceil(b / 10) * 10} is ${Math.ceil(b / 10) * 10 - b}, then on to ${a}.`,
        vocabDe: VOCAB_SUB,
      },
      rng,
    )

  switch (L) {
    case 1:
      return rng.bool() ? add(rng.int(3, 9), rng.int(3, 9), 'add_within20') : sub(rng.int(11, 20), rng.int(3, 9), 'sub_within20')
    case 2:
      return rng.bool() ? add(rng.int(21, 89), rng.int(2, 9), 'add_2x1') : sub(rng.int(31, 99), rng.int(2, 9), 'sub_2x1')
    case 3: {
      // No carry: ones digits sum under 10, tens digits sum under 10.
      const aOnes = rng.int(1, 4)
      const bOnes = rng.int(1, 9 - aOnes)
      const aTens = rng.int(1, 4)
      const bTens = rng.int(1, 9 - aTens)
      return add(aTens * 10 + aOnes, bTens * 10 + bOnes, 'add_2x2_nocarry')
    }
    case 4: {
      const aOnes = rng.int(5, 9)
      const bOnes = rng.int(10 - aOnes, 9)
      return add(rng.int(2, 8) * 10 + aOnes, rng.int(2, 8) * 10 + bOnes, 'add_2x2_carry')
    }
    case 5: {
      // Force a borrow: the subtrahend's ones digit is the larger one.
      const aOnes = rng.int(0, 4)
      const bOnes = rng.int(aOnes + 1, 9)
      const bTens = rng.int(1, 5)
      const aTens = rng.int(bTens + 1, 9)
      return sub(aTens * 10 + aOnes, bTens * 10 + bOnes, 'sub_2x2_borrow')
    }
    case 6:
      return add(rng.int(120, 780), rng.int(120, 780), 'add_3x3')
    case 7: {
      const b = rng.int(120, 480)
      return sub(rng.int(b + 40, 990), b, 'sub_3x3')
    }
    case 8: {
      // Scaled to 4-digit totals — the earlier levels already prove the
      // addend/subtrahend relationship at smaller sizes; this level is where
      // that same idea gets tested at a size worth taking seriously.
      const total = rng.int(400, 9999)
      const known = rng.int(80, total - 60)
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
    case 9: {
      const a = rng.int(400, 4000)
      const b = rng.int(200, 2000)
      const c = rng.int(100, 900)
      const answer = a + b - c
      return mkQuestion(
        {
          skillId,
          level: L,
          qType: 'add_sub_chain',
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
