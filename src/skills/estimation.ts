import type { Question, RNG, Skill } from '../types'
import { choicesFrom, ITEMS, lv, mkQuestion, NAMES } from './helpers'

// Estimation is the bridge to word problems: it builds the habit of asking
// "roughly what should this be?" before committing to an answer.
export const ladder = [
  'Round to 10, then add',
  'Round to 10, then subtract',
  'Estimate a 2-digit × 1-digit product',
  'Estimate with money',
  'Is this answer reasonable?',
  'Estimate 3-digit sums',
  'Estimate a division',
  'Pick the best estimate',
  'Estimate in a short story',
  'Estimate, then check against the exact answer',
]

const VOCAB = ['runden / gerundet', 'zusammen']

function r(n: number, to: number): number {
  return Math.round(n / to) * to
}

export function generate(level: number, rng: RNG): Question {
  const L = lv(level)
  const skillId = 'estimation'

  switch (L) {
    case 1: {
      const a = rng.int(21, 89)
      const b = rng.int(21, 89)
      const answer = r(a, 10) + r(b, 10)
      return mkQuestion(
        {
          skillId, level: L, qType: 'estimate_add_10',
          prompt_en: `Estimate ${a} + ${b} by rounding each number to the nearest 10.`,
          prompt_de: `Schätze ${a} + ${b}, indem du beide Zahlen auf Zehner rundest.`,
          answer,
          hint: `Round each number first, then add the two round numbers.`,
          explanation: `${a} rounds to ${r(a, 10)} and ${b} rounds to ${r(b, 10)}. ${r(a, 10)} + ${r(b, 10)} = ${answer}. The exact answer is ${a + b}, so the estimate is close.`,
          vocabDe: VOCAB,
        }, rng)
    }
    case 2: {
      const b = rng.int(21, 59)
      const a = rng.int(b + 20, 99)
      const answer = r(a, 10) - r(b, 10)
      return mkQuestion(
        {
          skillId, level: L, qType: 'estimate_sub_10',
          prompt_en: `Estimate ${a} − ${b} by rounding each number to the nearest 10.`,
          prompt_de: `Schätze ${a} − ${b}, indem du beide Zahlen auf Zehner rundest.`,
          answer,
          hint: `Round both numbers to the nearest 10 before subtracting.`,
          explanation: `${a} → ${r(a, 10)}, ${b} → ${r(b, 10)}. ${r(a, 10)} − ${r(b, 10)} = ${answer}. Exact: ${a - b}.`,
          vocabDe: VOCAB,
        }, rng)
    }
    case 3: {
      const a = rng.int(21, 89)
      const b = rng.int(3, 9)
      const answer = r(a, 10) * b
      return mkQuestion(
        {
          skillId, level: L, qType: 'estimate_product',
          prompt_en: `Estimate ${a} × ${b} by rounding ${a} to the nearest 10.`,
          prompt_de: `Schätze ${a} × ${b}, indem du ${a} auf Zehner rundest.`,
          answer,
          hint: `Round ${a} to ${r(a, 10)} first — multiplying by a round number is much easier.`,
          explanation: `${r(a, 10)} × ${b} = ${answer}. The exact answer is ${a * b}, so the estimate is within ${Math.abs(a * b - answer)}.`,
          vocabDe: VOCAB,
        }, rng)
    }
    case 4: {
      const prices = Array.from({ length: 3 }, () => rng.int(1, 9) + rng.pick([0.95, 0.99, 0.5]))
      const rounded = prices.map((p) => Math.round(p))
      const answer = rounded.reduce((a, b) => a + b, 0)
      return mkQuestion(
        {
          skillId, level: L, qType: 'estimate_money',
          prompt_en: `Roughly how much are these together?  €${prices.map((p) => p.toFixed(2)).join(', €')}  (Round each to the nearest euro.)`,
          prompt_de: `Wie viel kosten diese zusammen ungefähr?  €${prices.map((p) => p.toFixed(2)).join(', €')}  (Runde jeden Preis auf ganze Euro.)`,
          answer,
          hint: `A price like €4.99 is almost €5. Round each one, then add.`,
          explanation: `Rounded: €${rounded.join(', €')}. Together that is about €${answer}. The exact total is €${prices.reduce((a, b) => a + b, 0).toFixed(2)}.`,
          vocabDe: VOCAB,
        }, rng)
    }
    case 5: {
      const a = rng.int(31, 79)
      const b = rng.int(4, 9)
      const exact = a * b
      const wrong = rng.bool() ? exact * 10 : Math.round(exact / 10)
      const shown = rng.bool()
      return mkQuestion(
        {
          skillId, level: L, qType: 'is_reasonable',
          prompt_en: `Someone says ${a} × ${b} = ${shown ? exact : wrong}. Without working it out exactly, does that look about right?`,
          prompt_de: `Jemand sagt ${a} × ${b} = ${shown ? exact : wrong}. Sieht das ungefähr richtig aus, ohne genau zu rechnen?`,
          answer: shown ? 'Yes, about right' : 'No, too far off',
          answerType: 'choice',
          choices: rng.shuffle(['Yes, about right', 'No, too far off']),
          hint: `Round ${a} to ${r(a, 10)} and multiply by ${b}. Is the claim near that?`,
          explanation: `${r(a, 10)} × ${b} = ${r(a, 10) * b}, so the answer should be near there. ${shown ? `${exact} is, so it is about right.` : `${wrong} is nowhere near, so it is wrong. The real answer is ${exact}.`}`,
          vocabDe: VOCAB,
        }, rng)
    }
    case 6: {
      const a = rng.int(120, 899)
      const b = rng.int(120, 899)
      const answer = r(a, 100) + r(b, 100)
      return mkQuestion(
        {
          skillId, level: L, qType: 'estimate_add_100',
          prompt_en: `Estimate ${a} + ${b} by rounding each number to the nearest 100.`,
          prompt_de: `Schätze ${a} + ${b}, indem du beide Zahlen auf Hunderter rundest.`,
          answer,
          hint: `Round each to the nearest 100 first.`,
          explanation: `${a} → ${r(a, 100)}, ${b} → ${r(b, 100)}, and together that is ${answer}. Exact: ${a + b}.`,
          vocabDe: VOCAB,
        }, rng)
    }
    case 7: {
      const divisor = rng.int(3, 9)
      const answer = rng.int(10, 60)
      const dividend = divisor * answer + rng.int(1, divisor - 1)
      return mkQuestion(
        {
          skillId, level: L, qType: 'estimate_division',
          prompt_en: `About how many times does ${divisor} go into ${dividend}?`,
          prompt_de: `Wie oft passt ${divisor} ungefähr in ${dividend}?`,
          answer,
          hint: `Find a multiple of ${divisor} close to ${dividend} that you already know.`,
          explanation: `${divisor} × ${answer} = ${divisor * answer}, which is just under ${dividend}. So it goes in about ${answer} times.`,
          vocabDe: ['teilen durch', 'runden / gerundet'],
        }, rng)
    }
    case 8: {
      const a = rng.int(180, 940)
      const b = rng.int(12, 39)
      const exact = a * b
      const best = r(a, 100) * r(b, 10)
      return mkQuestion(
        {
          skillId, level: L, qType: 'best_estimate',
          prompt_en: `Which is the best estimate for ${a} × ${b}?`,
          prompt_de: `Welche Schätzung passt am besten zu ${a} × ${b}?`,
          answer: best,
          answerType: 'choice',
          choices: choicesFrom(best, [best * 10, Math.round(best / 10), best + r(a, 100) * 10, a + b], rng),
          hint: `Round both numbers to something easy, then multiply those.`,
          explanation: `${r(a, 100)} × ${r(b, 10)} = ${best}. The exact answer is ${exact}, so that estimate is the closest of the options.`,
          vocabDe: VOCAB,
        }, rng)
    }
    case 9: {
      const name = rng.pick(NAMES)
      const item = rng.pick(ITEMS)
      const perBox = rng.int(18, 29)
      const boxes = rng.int(4, 9)
      const answer = r(perBox, 10) * boxes
      return mkQuestion(
        {
          skillId, level: L, qType: 'estimate_story',
          prompt_en: `${name} has ${boxes} boxes with ${perBox} ${item.en} in each. Roughly how many ${item.en} is that altogether?`,
          prompt_de: `${name} hat ${boxes} Kisten mit je ${perBox} ${item.de}. Wie viele ${item.de} sind das ungefähr zusammen?`,
          answer,
          hint: `Round ${perBox} to the nearest 10 first, then multiply by ${boxes}.`,
          explanation: `${perBox} is about ${r(perBox, 10)}, and ${r(perBox, 10)} × ${boxes} = ${answer}. The exact total is ${perBox * boxes}.`,
          vocabDe: ['zusammen', 'runden / gerundet'],
        }, rng)
    }
    default: {
      const a = rng.int(180, 620)
      const b = rng.int(180, 620)
      const c = rng.int(3, 6)
      const estimate = (r(a, 100) + r(b, 100)) * c
      const exact = (a + b) * c
      return mkQuestion(
        {
          skillId, level: L, qType: 'estimate_then_check',
          prompt_en: `Estimate (${a} + ${b}) × ${c} by rounding to the nearest 100. Is your estimate above or below the exact answer?`,
          prompt_de: `Schätze (${a} + ${b}) × ${c}, indem du auf Hunderter rundest. Liegt deine Schätzung über oder unter dem genauen Ergebnis?`,
          answer: estimate > exact ? 'Above' : 'Below',
          answerType: 'choice',
          choices: rng.shuffle(['Above', 'Below']),
          hint: `Did rounding push each number up or down? Multiplying by ${c} magnifies whichever way it went.`,
          explanation: `Estimate: (${r(a, 100)} + ${r(b, 100)}) × ${c} = ${estimate}. Exact: (${a} + ${b}) × ${c} = ${exact}. So the estimate is ${estimate > exact ? 'above' : 'below'} — rounding ${estimate > exact ? 'up' : 'down'} got multiplied by ${c} as well.`,
          vocabDe: VOCAB,
        }, rng)
    }
  }
}

export const skill: Skill = {
  id: 'estimation',
  name_en: 'Estimation',
  name_de: 'Schätzen',
  kind: 'core',
  ladder,
  generate,
}
