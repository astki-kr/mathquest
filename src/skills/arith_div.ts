import type { Question, RNG, Skill } from '../types'
import { choicesFrom, lv, mkQuestion } from './helpers'

export const ladder = [
  'Halving and ÷2, ÷5, ÷10',
  '1-digit divisor, exact',
  '2-digit ÷ 1-digit, exact',
  '2-digit ÷ 1-digit, with remainder',
  '3-digit ÷ 1-digit, exact',
  '3-digit ÷ 1-digit, with remainder',
  'Dividing by 20, 25, 50',
  'Missing dividend or divisor',
  'Chained division',
  'Division inside order of operations',
]

const VOCAB = ['teilen durch', 'der Quotient']
const VOCAB_REST = ['teilen durch', 'der Rest']

export function generate(level: number, rng: RNG): Question {
  const L = lv(level)
  const skillId = 'arith_div'

  const exact = (dividend: number, divisor: number, qType: string) => {
    const answer = dividend / divisor
    return mkQuestion(
      {
        skillId,
        level: L,
        qType,
        prompt_en: `What is ${dividend} ÷ ${divisor}?`,
        prompt_de: `Wie viel ist ${dividend} geteilt durch ${divisor}?`,
        answer,
        hint: `Ask yourself: ${divisor} times what makes ${dividend}?`,
        explanation: `${divisor} × ${answer} = ${dividend}, so ${dividend} ÷ ${divisor} = ${answer}.`,
        vocabDe: VOCAB,
      },
      rng,
    )
  }

  const withRemainder = (dividend: number, divisor: number, qType: string) => {
    const q = Math.floor(dividend / divisor)
    const r = dividend % divisor
    return mkQuestion(
      {
        skillId,
        level: L,
        qType,
        prompt_en: `What is ${dividend} ÷ ${divisor}? Give the answer as "quotient r remainder", for example "7 r 2".`,
        prompt_de: `Wie viel ist ${dividend} geteilt durch ${divisor}? Antworte als "Quotient r Rest", zum Beispiel "7 r 2".`,
        answer: `${q} r ${r}`,
        answerType: 'text',
        hint: `Find the biggest multiple of ${divisor} that fits inside ${dividend}, then see what is left over.`,
        explanation: `${divisor} × ${q} = ${divisor * q}, and ${dividend} − ${divisor * q} = ${r}. So the answer is ${q} remainder ${r}.`,
        vocabDe: VOCAB_REST,
      },
      rng,
    )
  }

  switch (L) {
    case 1: {
      const divisor = rng.pick([2, 5, 10])
      const answer = rng.int(2, 10)
      return exact(divisor * answer, divisor, 'div_easy_divisor')
    }
    case 2: {
      const divisor = rng.int(2, 9)
      return exact(divisor * rng.int(2, 10), divisor, 'div_tables')
    }
    case 3: {
      const divisor = rng.int(3, 9)
      const answer = rng.int(11, Math.floor(99 / divisor))
      return exact(divisor * answer, divisor, 'div_2x1_exact')
    }
    case 4: {
      const divisor = rng.int(3, 9)
      let dividend = rng.int(20, 99)
      if (dividend % divisor === 0) dividend += 1
      return withRemainder(dividend, divisor, 'div_2x1_remainder')
    }
    case 5: {
      const divisor = rng.int(3, 9)
      const answer = rng.int(20, Math.floor(999 / divisor))
      return exact(divisor * answer, divisor, 'div_3x1_exact')
    }
    case 6: {
      const divisor = rng.int(3, 9)
      let dividend = rng.int(120, 899)
      if (dividend % divisor === 0) dividend += 1
      return withRemainder(dividend, divisor, 'div_3x1_remainder')
    }
    case 7: {
      const divisor = rng.pick([20, 25, 50])
      const answer = rng.int(2, 20)
      return exact(divisor * answer, divisor, 'div_round_divisor')
    }
    case 8: {
      const divisor = rng.int(3, 12)
      const answer = rng.int(4, 15)
      const dividend = divisor * answer
      const hideDividend = rng.bool()
      return mkQuestion(
        {
          skillId,
          level: L,
          qType: hideDividend ? 'missing_dividend' : 'missing_divisor',
          prompt_en: hideDividend
            ? `? ÷ ${divisor} = ${answer}. What is the missing number?`
            : `${dividend} ÷ ? = ${answer}. What is the missing number?`,
          prompt_de: hideDividend
            ? `? geteilt durch ${divisor} = ${answer}. Welche Zahl fehlt?`
            : `${dividend} geteilt durch ? = ${answer}. Welche Zahl fehlt?`,
          answer: hideDividend ? dividend : divisor,
          hint: hideDividend
            ? `Division undone is multiplication: ${divisor} × ${answer}.`
            : `If ${dividend} splits into groups of ${answer}, how many groups is that? Try ${dividend} ÷ ${answer}.`,
          explanation: hideDividend
            ? `${divisor} × ${answer} = ${dividend}.`
            : `${dividend} ÷ ${answer} = ${divisor}, so the missing number is ${divisor}.`,
          vocabDe: VOCAB,
        },
        rng,
      )
    }
    case 9: {
      const c = rng.int(2, 5)
      const b = rng.int(2, 6)
      const answer = rng.int(2, 12)
      const start = answer * b * c
      return mkQuestion(
        {
          skillId,
          level: L,
          qType: 'div_chain',
          prompt_en: `What is ${start} ÷ ${b} ÷ ${c}?`,
          prompt_de: `Wie viel ist ${start} geteilt durch ${b} geteilt durch ${c}?`,
          answer,
          hint: `Work left to right: ${start} ÷ ${b} first.`,
          explanation: `${start} ÷ ${b} = ${start / b}, then ${start / b} ÷ ${c} = ${answer}. Dividing twice is the same as dividing by ${b * c}.`,
          vocabDe: VOCAB,
        },
        rng,
      )
    }
    default: {
      const divisor = rng.int(2, 9)
      const quotient = rng.int(4, 15)
      const dividend = divisor * quotient
      const c = rng.int(2, 12)
      const plus = rng.bool()
      const answer = plus ? quotient + c : quotient - c
      const wrongOrder = plus ? dividend / (divisor + c) : dividend / divisor - c
      return mkQuestion(
        {
          skillId,
          level: L,
          qType: 'div_order_ops',
          prompt_en: `What is ${dividend} ÷ ${divisor} ${plus ? '+' : '−'} ${c}?`,
          prompt_de: `Wie viel ist ${dividend} geteilt durch ${divisor} ${plus ? '+' : '−'} ${c}?`,
          answer,
          answerType: 'choice',
          choices: choicesFrom(answer, [Math.round(wrongOrder), answer + 1, answer - 1, quotient, dividend - c], rng),
          hint: `Division comes before adding or subtracting. Start with ${dividend} ÷ ${divisor}.`,
          explanation: `${dividend} ÷ ${divisor} = ${quotient}, then ${quotient} ${plus ? '+' : '−'} ${c} = ${answer}.`,
          vocabDe: VOCAB,
        },
        rng,
      )
    }
  }
}

export const skill: Skill = {
  id: 'arith_div',
  name_en: 'Division & Remainders',
  name_de: 'Division und Rest',
  kind: 'strength',
  ladder,
  generate,
}
