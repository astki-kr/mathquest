import type { Question, RNG, Skill } from '../types'
import { choicesFrom, lv, mkQuestion } from './helpers'

export const ladder = [
  '1-digit × 1-digit',
  '2-digit × 1-digit, no carry',
  '2-digit × 1-digit, with carry',
  '2-digit × 2-digit, round numbers',
  '2-digit × 2-digit',
  '3-digit × 1-digit',
  '3-digit × 2-digit',
  'Missing factor',
  'Chained multiplication',
  'Order of operations',
]

const VOCAB = ['mal', 'das Produkt']

/** Off-by-one-digit and place-value slips — the errors a child actually makes. */
function mulDistractors(a: number, b: number, product: number): number[] {
  return [product + a, product - a, product + b, product - b, a * (b + 1), a + b, product * 10, Math.round(product / 10)]
}

export function generate(level: number, rng: RNG): Question {
  const L = lv(level)
  const skillId = 'arith_mul'

  const simple = (a: number, b: number, qType: string) => {
    const answer = a * b
    return mkQuestion(
      {
        skillId,
        level: L,
        qType,
        prompt_en: `What is ${a} × ${b}?`,
        prompt_de: `Wie viel ist ${a} × ${b}?`,
        answer,
        hint:
          a >= 10
            ? `Split ${a} into ${Math.floor(a / 10) * 10} and ${a % 10}, multiply each by ${b}, then add.`
            : `Count up in ${b}s, ${a} times — or use a fact you already know.`,
        explanation:
          a >= 10
            ? `${Math.floor(a / 10) * 10} × ${b} = ${Math.floor(a / 10) * 10 * b}, and ${a % 10} × ${b} = ${(a % 10) * b}. Add them: ${answer}.`
            : `${a} × ${b} = ${answer}.`,
        vocabDe: VOCAB,
      },
      rng,
    )
  }

  switch (L) {
    case 1:
      return simple(rng.int(2, 9), rng.int(2, 9), 'mul_1x1')

    case 2: {
      // No carry: every partial product stays under 10.
      const b = rng.int(2, 4)
      const tens = rng.int(1, Math.floor(9 / b))
      const ones = rng.int(1, Math.floor(9 / b))
      return simple(tens * 10 + ones, b, 'mul_2x1_nocarry')
    }

    case 3: {
      // With carry: the ones digit times the multiplier must spill over 10.
      const b = rng.int(3, 9)
      const ones = rng.int(Math.ceil(10 / b), 9)
      const tens = rng.int(1, 9)
      return simple(tens * 10 + ones, b, 'mul_2x1_carry')
    }

    case 4: {
      const b = rng.pick([20, 30, 40, 50, 60])
      return simple(rng.int(11, 49), b, 'mul_2x2_round')
    }

    case 5:
      return simple(rng.int(12, 49), rng.int(12, 29), 'mul_2x2')

    case 6:
      return simple(rng.int(102, 899), rng.int(3, 9), 'mul_3x1')

    case 7:
      // Mentally tractable 2-digit multipliers only.
      return simple(rng.int(105, 480), rng.pick([11, 12, 15, 20, 21, 25, 30, 50]), 'mul_3x2')

    case 8: {
      const a = rng.pick([12, 15, 16, 18, 24, 25, 32, 45])
      const missing = rng.int(3, 12)
      const product = a * missing
      return mkQuestion(
        {
          skillId,
          level: L,
          qType: 'missing_factor',
          prompt_en: `${a} × ? = ${product}. What is the missing number?`,
          prompt_de: `${a} × ? = ${product}. Welche Zahl fehlt?`,
          answer: missing,
          hint: `Multiplication undone is division. What is ${product} ÷ ${a}?`,
          explanation: `${product} ÷ ${a} = ${missing}, so ${a} × ${missing} = ${product}.`,
          vocabDe: ['das Produkt', 'teilen durch'],
        },
        rng,
      )
    }

    case 9: {
      const a = rng.int(2, 12)
      const b = rng.int(2, 6)
      const c = rng.int(2, 5)
      const answer = a * b * c
      return mkQuestion(
        {
          skillId,
          level: L,
          qType: 'mul_chain',
          prompt_en: `What is ${a} × ${b} × ${c}?`,
          prompt_de: `Wie viel ist ${a} × ${b} × ${c}?`,
          answer,
          hint: `Do it in any order. ${b} × ${c} = ${b * c} might be the easier pair first.`,
          explanation: `${b} × ${c} = ${b * c}, then ${a} × ${b * c} = ${answer}. Multiplying in a different order gives the same result.`,
          vocabDe: VOCAB,
        },
        rng,
      )
    }

    default: {
      // Order of operations: multiplication binds tighter than addition.
      const a = rng.int(3, 12)
      const b = rng.int(3, 9)
      const c = rng.int(2, 9)
      const plus = rng.bool()
      const answer = plus ? a * b + c : a * b - c
      const wrongOrder = plus ? a * (b + c) : a * (b - c)
      return mkQuestion(
        {
          skillId,
          level: L,
          qType: 'mul_order_ops',
          prompt_en: `What is ${a} × ${b} ${plus ? '+' : '−'} ${c}?`,
          prompt_de: `Wie viel ist ${a} × ${b} ${plus ? '+' : '−'} ${c}?`,
          answer,
          answerType: 'choice',
          choices: choicesFrom(answer, [wrongOrder, answer + 1, answer - 1, ...mulDistractors(a, b, a * b)], rng),
          hint: `Multiplication happens before adding or subtracting. Work out ${a} × ${b} first.`,
          explanation: `${a} × ${b} = ${a * b}, then ${a * b} ${plus ? '+' : '−'} ${c} = ${answer}. Doing the ${plus ? 'addition' : 'subtraction'} first would give ${wrongOrder}, which is the trap.`,
          vocabDe: VOCAB,
        },
        rng,
      )
    }
  }
}

export const skill: Skill = {
  id: 'arith_mul',
  name_en: 'Multiplication',
  name_de: 'Multiplikation',
  kind: 'strength',
  ladder,
  generate,
}
