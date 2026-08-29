import type { Question, RNG, Skill } from '../types'
import { choicesFrom, lv, mkQuestion } from './helpers'

export const ladder = [
  'Squares up to 10²',
  'Cubes up to 5³',
  'Powers of 2',
  'Powers of 3, 4 and 5',
  'Reading a^b notation',
  'Square roots of square numbers',
  'Missing exponent',
  'Comparing powers',
  'Multiplying powers of the same base',
  'Powers inside order of operations',
]

const VOCAB = ['die Potenz', 'hoch']

export function generate(level: number, rng: RNG): Question {
  const L = lv(level)
  const skillId = 'exponents'

  const power = (base: number, exp: number, qType: string) => {
    const answer = base ** exp
    const expanded = Array(exp).fill(base).join(' × ')
    return mkQuestion(
      {
        skillId,
        level: L,
        qType,
        prompt_en: `What is ${base}${sup(exp)}?`,
        prompt_de: `Wie viel ist ${base} hoch ${exp}?`,
        answer,
        hint: `${base}${sup(exp)} means ${base} multiplied by itself ${exp} times.`,
        explanation: `${base}${sup(exp)} = ${expanded} = ${answer}.`,
        vocabDe: VOCAB,
      },
      rng,
    )
  }

  switch (L) {
    case 1:
      return power(rng.int(2, 10), 2, 'square')
    case 2:
      return power(rng.int(2, 5), 3, 'cube')
    case 3:
      return power(2, rng.int(2, 10), 'power_of_2')
    case 4:
      return power(rng.pick([3, 4, 5]), rng.int(2, 4), 'power_small_base')
    case 5: {
      const base = rng.int(2, 6)
      const exp = rng.int(2, 4)
      const answer = base ** exp
      return mkQuestion(
        {
          skillId,
          level: L,
          qType: 'read_notation',
          prompt_en: `Written out, ${Array(exp).fill(base).join(' × ')} is ${base}${sup(exp)}. What does it equal?`,
          prompt_de: `Ausgeschrieben ist ${Array(exp).fill(base).join(' × ')} gleich ${base} hoch ${exp}. Wie viel ist das?`,
          answer,
          hint: `Multiply step by step: ${base} × ${base} = ${base * base}, then keep going.`,
          explanation: `${base}${sup(exp)} = ${answer}. The small number tells you how many ${base}s to multiply, not what to multiply by.`,
          vocabDe: VOCAB,
        },
        rng,
      )
    }
    case 6: {
      const root = rng.int(2, 15)
      const square = root * root
      return mkQuestion(
        {
          skillId,
          level: L,
          qType: 'square_root',
          prompt_en: `What is the square root of ${square}?`,
          prompt_de: `Was ist die Quadratwurzel aus ${square}?`,
          answer: root,
          hint: `Which number multiplied by itself gives ${square}?`,
          explanation: `${root} × ${root} = ${square}, so the square root of ${square} is ${root}.`,
          vocabDe: VOCAB,
        },
        rng,
      )
    }
    case 7: {
      const base = rng.pick([2, 3, 5, 10])
      const exp = rng.int(2, base === 2 ? 8 : 4)
      return mkQuestion(
        {
          skillId,
          level: L,
          qType: 'missing_exponent',
          prompt_en: `${base}^? = ${base ** exp}. What is the missing exponent?`,
          prompt_de: `${base} hoch ? = ${base ** exp}. Welcher Exponent fehlt?`,
          answer: exp,
          hint: `Keep multiplying by ${base} and count how many times it takes.`,
          explanation: `${Array(exp).fill(base).join(' × ')} = ${base ** exp}, and that is ${exp} lots of ${base}, so the exponent is ${exp}.`,
          vocabDe: VOCAB,
        },
        rng,
      )
    }
    case 8: {
      const a = { b: rng.int(2, 5), e: rng.int(2, 4) }
      const b = { b: rng.int(2, 5), e: rng.int(2, 4) }
      const av = a.b ** a.e
      const bv = b.b ** b.e
      if (av === bv) return generate(L, rng)
      const bigger = av > bv ? `${a.b}${sup(a.e)}` : `${b.b}${sup(b.e)}`
      return mkQuestion(
        {
          skillId,
          level: L,
          qType: 'compare_powers',
          prompt_en: `Which is bigger: ${a.b}${sup(a.e)} or ${b.b}${sup(b.e)}?`,
          prompt_de: `Was ist größer: ${a.b} hoch ${a.e} oder ${b.b} hoch ${b.e}?`,
          answer: bigger,
          answerType: 'choice',
          choices: rng.shuffle([`${a.b}${sup(a.e)}`, `${b.b}${sup(b.e)}`]),
          hint: `Work each one out fully before comparing — a bigger base does not always win.`,
          explanation: `${a.b}${sup(a.e)} = ${av} and ${b.b}${sup(b.e)} = ${bv}, so ${bigger} is bigger.`,
          vocabDe: VOCAB,
        },
        rng,
      )
    }
    case 9: {
      const base = rng.pick([2, 3, 5])
      const e1 = rng.int(2, 4)
      const e2 = rng.int(2, 4)
      const answer = base ** (e1 + e2)
      return mkQuestion(
        {
          skillId,
          level: L,
          qType: 'multiply_powers',
          prompt_en: `What is ${base}${sup(e1)} × ${base}${sup(e2)}?`,
          prompt_de: `Wie viel ist ${base} hoch ${e1} mal ${base} hoch ${e2}?`,
          answer,
          answerType: 'choice',
          choices: choicesFrom(answer, [base ** (e1 * e2), base ** e1 * e2, (base * base) ** (e1 + e2), base ** (e1 + e2 - 1)], rng),
          hint: `Count the total number of ${base}s being multiplied together.`,
          explanation: `${base}${sup(e1)} is ${e1} ${base}s and ${base}${sup(e2)} is ${e2} more, so altogether ${e1 + e2} ${base}s: ${base}${sup(e1 + e2)} = ${answer}. You add the exponents, not multiply them.`,
          vocabDe: VOCAB,
        },
        rng,
      )
    }
    default: {
      const base = rng.int(2, 6)
      const c = rng.int(2, 12)
      const plus = rng.bool()
      const answer = plus ? base ** 2 + c : base ** 2 - c
      const wrongOrder = plus ? (base + c) ** 2 : (base - c) ** 2
      return mkQuestion(
        {
          skillId,
          level: L,
          qType: 'power_order_ops',
          prompt_en: `What is ${base}² ${plus ? '+' : '−'} ${c}?`,
          prompt_de: `Wie viel ist ${base} hoch 2 ${plus ? '+' : '−'} ${c}?`,
          answer,
          answerType: 'choice',
          choices: choicesFrom(answer, [wrongOrder, base * 2 + c, answer + 1, answer - 1], rng),
          hint: `Powers come before adding and subtracting. Work out ${base}² first.`,
          explanation: `${base}² = ${base ** 2}, then ${base ** 2} ${plus ? '+' : '−'} ${c} = ${answer}.`,
          vocabDe: VOCAB,
        },
        rng,
      )
    }
  }
}

const SUPS = ['⁰', '¹', '²', '³', '⁴', '⁵', '⁶', '⁷', '⁸', '⁹']
function sup(n: number): string {
  return String(n)
    .split('')
    .map((d) => SUPS[Number(d)])
    .join('')
}

export const skill: Skill = {
  id: 'exponents',
  name_en: 'Exponents & Powers',
  name_de: 'Potenzen',
  kind: 'core',
  ladder,
  generate,
}
