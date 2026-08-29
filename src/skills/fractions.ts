import type { Question, RNG, Skill } from '../types'
import { choicesFrom, lv, mkQuestion, round } from './helpers'

export const ladder = [
  'Half and quarter of small numbers',
  'Unit fractions of a number',
  'Non-unit fractions (2/3, 3/4)',
  'Naming the fraction shown',
  'Equivalent fractions',
  'Simplify a fraction',
  'Compare two fractions',
  'Add fractions, same denominator',
  'Add fractions, related denominators',
  'Fraction of a fraction',
]

const VOCAB = ['der Bruch', 'die Hälfte']
const VOCAB_PARTS = ['der Zähler', 'der Nenner']

function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b)
}

export function generate(level: number, rng: RNG): Question {
  const L = lv(level)
  const skillId = 'fractions'

  const fracOf = (num: number, den: number, whole: number, qType: string) => {
    const answer = round((num / den) * whole)
    const one = round(whole / den)
    return mkQuestion(
      {
        skillId,
        level: L,
        qType,
        prompt_en: `What is ${num}/${den} of ${whole}?`,
        prompt_de: `Wie viel sind ${num}/${den} von ${whole}?`,
        answer,
        hint: `Divide ${whole} by ${den} to find one part, then take ${num} of them.`,
        explanation: `${whole} ÷ ${den} = ${one}, and ${one} × ${num} = ${answer}.`,
        vocabDe: VOCAB,
      },
      rng,
    )
  }

  switch (L) {
    case 1: {
      const den = rng.pick([2, 4])
      return fracOf(1, den, den * rng.int(2, 12), 'frac_half_quarter')
    }
    case 2: {
      const den = rng.pick([2, 3, 4, 5, 10])
      return fracOf(1, den, den * rng.int(3, 20), 'frac_unit')
    }
    case 3: {
      const den = rng.pick([3, 4, 5, 8])
      const num = rng.int(2, den - 1)
      return fracOf(num, den, den * rng.int(3, 20), 'frac_non_unit')
    }
    case 4: {
      const den = rng.pick([4, 5, 6, 8, 10])
      const num = rng.int(1, den - 1)
      const shaded = num
      return mkQuestion(
        {
          skillId,
          level: L,
          qType: 'name_fraction',
          prompt_en: `A bar is cut into ${den} equal pieces and ${shaded} of them are shaded. What fraction is shaded? Write it as a/b.`,
          prompt_de: `Ein Balken ist in ${den} gleiche Teile geteilt, ${shaded} davon sind gefärbt. Welcher Bruch ist gefärbt? Schreibe ihn als a/b.`,
          answer: `${num}/${den}`,
          answerType: 'text',
          hint: `The bottom number is how many pieces in total; the top is how many are shaded.`,
          explanation: `${shaded} shaded out of ${den} pieces is ${num}/${den}. The bottom number (Nenner) counts the pieces, the top (Zähler) counts the shaded ones.`,
          vocabDe: VOCAB_PARTS,
        },
        rng,
      )
    }
    case 5: {
      const den = rng.pick([2, 3, 4, 5])
      const num = rng.int(1, den - 1)
      const k = rng.int(2, 6)
      return mkQuestion(
        {
          skillId,
          level: L,
          qType: 'equivalent_fraction',
          prompt_en: `${num}/${den} = ?/${den * k}. What is the missing top number?`,
          prompt_de: `${num}/${den} = ?/${den * k}. Welcher Zähler fehlt?`,
          answer: num * k,
          hint: `The bottom was multiplied by ${k}, so the top must be too.`,
          explanation: `${den} × ${k} = ${den * k}, so ${num} × ${k} = ${num * k}. The fraction ${num * k}/${den * k} is the same amount as ${num}/${den}.`,
          vocabDe: VOCAB_PARTS,
        },
        rng,
      )
    }
    case 6: {
      const base = rng.pick([2, 3, 4, 5, 6])
      const num0 = rng.int(1, base - 1)
      const k = rng.int(2, 5)
      const num = num0 * k
      const den = base * k
      return mkQuestion(
        {
          skillId,
          level: L,
          qType: 'simplify_fraction',
          prompt_en: `Write ${num}/${den} in its simplest form, as a/b.`,
          prompt_de: `Kürze ${num}/${den} so weit wie möglich, als a/b.`,
          answer: `${num0}/${base}`,
          answerType: 'text',
          hint: `What number divides into both ${num} and ${den}?`,
          explanation: `Both ${num} and ${den} divide by ${gcd(num, den)}: ${num} ÷ ${k} = ${num0} and ${den} ÷ ${k} = ${base}. So it simplifies to ${num0}/${base}.`,
          vocabDe: VOCAB_PARTS,
        },
        rng,
      )
    }
    case 7: {
      const a = { n: rng.int(1, 4), d: rng.pick([5, 6, 8]) }
      const b = { n: rng.int(1, 4), d: rng.pick([3, 4, 10]) }
      const av = a.n / a.d
      const bv = b.n / b.d
      if (av === bv) return generate(L, rng)
      const bigger = av > bv ? `${a.n}/${a.d}` : `${b.n}/${b.d}`
      const smaller = av > bv ? `${b.n}/${b.d}` : `${a.n}/${a.d}`
      return mkQuestion(
        {
          skillId,
          level: L,
          qType: 'compare_fractions',
          prompt_en: `Which is bigger: ${a.n}/${a.d} or ${b.n}/${b.d}?`,
          prompt_de: `Welcher Bruch ist größer: ${a.n}/${a.d} oder ${b.n}/${b.d}?`,
          answer: bigger,
          answerType: 'choice',
          choices: rng.shuffle([`${a.n}/${a.d}`, `${b.n}/${b.d}`]),
          hint: `Compare both to a half, or give them the same bottom number.`,
          explanation: `${a.n}/${a.d} is ${round(av, 3)} and ${b.n}/${b.d} is ${round(bv, 3)}, so ${bigger} is bigger than ${smaller}.`,
          vocabDe: VOCAB_PARTS,
        },
        rng,
      )
    }
    case 8: {
      const den = rng.pick([5, 6, 7, 8, 9, 10])
      const a = rng.int(1, den - 2)
      const b = rng.int(1, den - a - 1)
      return mkQuestion(
        {
          skillId,
          level: L,
          qType: 'add_same_denominator',
          prompt_en: `What is ${a}/${den} + ${b}/${den}? Write it as a/b.`,
          prompt_de: `Wie viel ist ${a}/${den} + ${b}/${den}? Schreibe als a/b.`,
          answer: `${a + b}/${den}`,
          answerType: 'text',
          hint: `The pieces are the same size, so just count how many you have altogether.`,
          explanation: `${a} pieces plus ${b} pieces is ${a + b} pieces, each still a ${den}th: ${a + b}/${den}. The bottom number does not change.`,
          vocabDe: VOCAB_PARTS,
        },
        rng,
      )
    }
    case 9: {
      const smallDen = rng.pick([2, 3, 4])
      const k = rng.int(2, 4)
      const bigDen = smallDen * k
      const a = 1
      const b = rng.int(1, bigDen - k - 1)
      const total = a * k + b
      return mkQuestion(
        {
          skillId,
          level: L,
          qType: 'add_related_denominators',
          prompt_en: `What is ${a}/${smallDen} + ${b}/${bigDen}? Write it as a/b.`,
          prompt_de: `Wie viel ist ${a}/${smallDen} + ${b}/${bigDen}? Schreibe als a/b.`,
          answer: `${total}/${bigDen}`,
          answerType: 'text',
          hint: `Change ${a}/${smallDen} so it has ${bigDen} on the bottom, then add.`,
          explanation: `${a}/${smallDen} is the same as ${a * k}/${bigDen}. Then ${a * k}/${bigDen} + ${b}/${bigDen} = ${total}/${bigDen}.`,
          vocabDe: VOCAB_PARTS,
        },
        rng,
      )
    }
    default: {
      const d1 = rng.pick([2, 3, 4])
      const d2 = rng.pick([2, 3, 4, 5])
      const whole = d1 * d2 * rng.int(2, 8)
      const step1 = whole / d1
      const answer = step1 / d2
      return mkQuestion(
        {
          skillId,
          level: L,
          qType: 'fraction_of_fraction',
          prompt_en: `What is 1/${d2} of 1/${d1} of ${whole}?`,
          prompt_de: `Wie viel ist 1/${d2} von 1/${d1} von ${whole}?`,
          answer,
          answerType: 'choice',
          choices: choicesFrom(answer, [step1, whole / (d1 + d2), round(whole / d2), answer * 2], rng),
          hint: `Do the inside first: 1/${d1} of ${whole}. Then take 1/${d2} of that.`,
          explanation: `1/${d1} of ${whole} is ${step1}. Then 1/${d2} of ${step1} is ${answer}. That is the same as 1/${d1 * d2} of ${whole}.`,
          vocabDe: VOCAB_PARTS,
        },
        rng,
      )
    }
  }
}

export const skill: Skill = {
  id: 'fractions',
  name_en: 'Fractions',
  name_de: 'Brüche',
  kind: 'core',
  ladder,
  generate,
}
