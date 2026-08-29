import type { Question, RNG, Skill } from '../types'
import { choicesFrom, lv, mkQuestion, round } from './helpers'

export const ladder = [
  '50% and 100% of round numbers',
  '10% and 25% of round numbers',
  '10, 20 and 50% of 2-3 digit numbers',
  '5%, 15% and 75%',
  'Any multiple of 5%',
  'Any percent of a round number',
  'Reverse: 12 is what percent of 48?',
  'Reverse: 20% of ? = 15',
  'Percentage increase and decrease',
  'Two-step: 10% off, then 20% off',
]

const VOCAB = ['das Prozent']

/** How to get there mentally — the method, not the answer. */
function method(pct: number, whole: number): string {
  if (pct === 50) return `Half of ${whole}`
  if (pct === 100) return `All of ${whole}`
  if (pct === 25) return `A quarter of ${whole} — halve it, then halve again`
  if (pct === 10) return `A tenth of ${whole} — move the digits one place right`
  if (pct === 75) return `Three quarters — a quarter is ${round(whole / 4)}, so take three of them`
  if (pct % 10 === 0) return `10% of ${whole} is ${round(whole / 10)}, so take ${pct / 10} of those`
  if (pct % 5 === 0) return `10% is ${round(whole / 10)} and 5% is half of that (${round(whole / 20)})`
  return `1% of ${whole} is ${round(whole / 100)}, so take ${pct} of those`
}

export function generate(level: number, rng: RNG): Question {
  const L = lv(level)
  const skillId = 'percentages'

  const pctOf = (pct: number, whole: number, qType: string) => {
    const answer = round((pct / 100) * whole)
    return mkQuestion(
      {
        skillId,
        level: L,
        qType,
        prompt_en: `What is ${pct}% of ${whole}?`,
        prompt_de: `Wie viel sind ${pct}% von ${whole}?`,
        answer,
        hint: `${method(pct, whole)}.`,
        explanation: `${method(pct, whole)} gives ${answer}.`,
        vocabDe: VOCAB,
      },
      rng,
    )
  }

  switch (L) {
    case 1:
      return pctOf(rng.pick([50, 100]), rng.pick([20, 40, 60, 80, 100, 200]), 'pct_50_100')
    case 2:
      return pctOf(rng.pick([10, 25]), rng.pick([40, 60, 80, 100, 200, 400]), 'pct_10_25')
    case 3:
      return pctOf(rng.pick([10, 20, 50]), rng.int(4, 96) * 10, 'pct_10_20_50')
    case 4:
      return pctOf(rng.pick([5, 15, 75]), rng.pick([20, 40, 60, 80, 120, 160, 200, 240]), 'pct_5_15_75')
    case 5:
      return pctOf(rng.int(1, 19) * 5, rng.int(2, 30) * 20, 'pct_any_5')
    case 6:
      return pctOf(rng.int(1, 99), rng.pick([100, 200, 300, 400, 500, 600, 800]), 'pct_arbitrary')
    case 7: {
      // Reverse: part is what percent of whole? Keep the answer a clean percent.
      const whole = rng.pick([40, 48, 50, 60, 80, 120, 200])
      const fraction = rng.pick([0.25, 0.5, 0.75, 0.1, 0.2])
      const part = round(whole * fraction)
      const answer = round(fraction * 100)
      return mkQuestion(
        {
          skillId,
          level: L,
          qType: 'reverse_percent',
          prompt_en: `${part} is what percent of ${whole}?`,
          prompt_de: `${part} sind wie viel Prozent von ${whole}?`,
          answer,
          hint: `What fraction of ${whole} is ${part}? Turn that fraction into hundredths.`,
          explanation: `${part} out of ${whole} is ${part}/${whole}, which simplifies to ${fraction === 0.5 ? '1/2' : fraction === 0.25 ? '1/4' : fraction === 0.75 ? '3/4' : fraction === 0.1 ? '1/10' : '1/5'} — that is ${answer}%.`,
          vocabDe: VOCAB,
        },
        rng,
      )
    }
    case 8: {
      const pct = rng.pick([10, 20, 25, 50, 5])
      const whole = rng.int(2, 30) * 20
      const part = round((pct / 100) * whole)
      return mkQuestion(
        {
          skillId,
          level: L,
          qType: 'reverse_whole',
          prompt_en: `${pct}% of ? = ${part}. What is the missing number?`,
          prompt_de: `${pct}% von ? = ${part}. Welche Zahl fehlt?`,
          answer: whole,
          hint: `If ${pct}% is ${part}, what is 1%? Then multiply by 100.`,
          explanation: `1% is ${part} ÷ ${pct} = ${round(part / pct)}. So 100% is ${round(part / pct)} × 100 = ${whole}.`,
          vocabDe: VOCAB,
        },
        rng,
      )
    }
    case 9: {
      const whole = rng.pick([40, 60, 80, 120, 200, 250, 400])
      const pct = rng.pick([10, 20, 25, 50])
      const up = rng.bool()
      const change = round((pct / 100) * whole)
      const answer = up ? whole + change : whole - change
      return mkQuestion(
        {
          skillId,
          level: L,
          qType: up ? 'percent_increase' : 'percent_decrease',
          prompt_en: up
            ? `A price of ${whole} goes up by ${pct}%. What is the new price?`
            : `A price of ${whole} is reduced by ${pct}%. What is the new price?`,
          prompt_de: up
            ? `Ein Preis von ${whole} steigt um ${pct}%. Wie hoch ist der neue Preis?`
            : `Ein Preis von ${whole} wird um ${pct}% gesenkt. Wie hoch ist der neue Preis?`,
          answer,
          hint: `Work out ${pct}% of ${whole} first, then ${up ? 'add it on' : 'take it away'}.`,
          explanation: `${pct}% of ${whole} is ${change}. ${whole} ${up ? '+' : '−'} ${change} = ${answer}.`,
          vocabDe: VOCAB,
        },
        rng,
      )
    }
    default: {
      // Two successive discounts — the classic "not 30% off" trap.
      const whole = rng.pick([200, 400, 500, 800, 1000])
      const first = 10
      const second = 20
      const afterFirst = round(whole * 0.9)
      const answer = round(afterFirst * 0.8)
      const naive = round(whole * 0.7)
      return mkQuestion(
        {
          skillId,
          level: L,
          qType: 'two_step_discount',
          prompt_en: `A jacket costs ${whole}. It is reduced by ${first}%, and then reduced by another ${second}%. What does it cost now?`,
          prompt_de: `Eine Jacke kostet ${whole}. Sie wird um ${first}% reduziert und danach noch einmal um ${second}%. Was kostet sie jetzt?`,
          answer,
          answerType: 'choice',
          choices: choicesFrom(answer, [naive, round(whole * 0.72), afterFirst, round(whole * 0.75)], rng),
          hint: `The second discount comes off the new price, not the original one.`,
          explanation: `${first}% off ${whole} leaves ${afterFirst}. Then ${second}% off ${afterFirst} leaves ${answer}. It is not ${naive}, because the second cut applies to the smaller price.`,
          vocabDe: VOCAB,
        },
        rng,
      )
    }
  }
}

export const skill: Skill = {
  id: 'percentages',
  name_en: 'Percentages',
  name_de: 'Prozentrechnung',
  kind: 'core',
  ladder,
  generate,
}
