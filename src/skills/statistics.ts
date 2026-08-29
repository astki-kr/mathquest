import type { Question, RNG, Skill } from '../types'
import { choicesFrom, lv, mkQuestion, round } from './helpers'
import { median as medianOf } from '../lib/util'

export const ladder = [
  'Mean of 3 small numbers',
  'Mean of 4-5 numbers',
  'Median, odd number of values',
  'Median, even number of values',
  'Mode',
  'Range',
  'Choosing the right statistic',
  'Missing value for a target mean',
  'How adding a value changes the mean',
  'Comparing two data sets',
]

const VOCAB_MEAN = ['der Mittelwert']
const VOCAB_MEDIAN = ['der Median']
const VOCAB_MODE = ['der Modalwert']
const VOCAB_RANGE = ['die Spannweite']

/** Values that divide evenly, so the mean stays mentally computable. */
function meanSet(rng: RNG, n: number, max = 30): number[] {
  const target = rng.int(4, max)
  const values: number[] = []
  let remaining = target * n
  for (let i = 0; i < n - 1; i++) {
    const lo = Math.max(1, remaining - (n - 1 - i) * max)
    const hi = Math.min(max, remaining - (n - 1 - i))
    values.push(rng.int(lo, Math.max(lo, hi)))
    remaining -= values[i]
  }
  values.push(remaining)
  return rng.shuffle(values)
}

export function generate(level: number, rng: RNG): Question {
  const L = lv(level)
  const skillId = 'statistics'

  const meanQ = (n: number, qType: string) => {
    const values = meanSet(rng, n)
    const total = values.reduce((a, b) => a + b, 0)
    const answer = round(total / n)
    return mkQuestion(
      {
        skillId,
        level: L,
        qType,
        prompt_en: `What is the mean of ${values.join(', ')}?`,
        prompt_de: `Wie groß ist der Mittelwert von ${values.join(', ')}?`,
        answer,
        hint: `Add them all up, then share the total between ${n} equally.`,
        explanation: `${values.join(' + ')} = ${total}. Then ${total} ÷ ${n} = ${answer}.`,
        vocabDe: VOCAB_MEAN,
      },
      rng,
    )
  }

  switch (L) {
    case 1:
      return meanQ(3, 'mean_3')
    case 2:
      return meanQ(rng.pick([4, 5]), 'mean_4_5')
    case 3: {
      const values = rng.shuffle(Array.from({ length: 5 }, () => rng.int(2, 40)))
      const answer = medianOf(values)
      return mkQuestion(
        {
          skillId,
          level: L,
          qType: 'median_odd',
          prompt_en: `What is the median of ${values.join(', ')}?`,
          prompt_de: `Was ist der Median von ${values.join(', ')}?`,
          answer,
          hint: `Put them in order first, then find the one in the middle.`,
          explanation: `In order: ${values.slice().sort((a, b) => a - b).join(', ')}. The middle value is ${answer}.`,
          vocabDe: VOCAB_MEDIAN,
        },
        rng,
      )
    }
    case 4: {
      const values = rng.shuffle(Array.from({ length: 6 }, () => rng.int(2, 40) * 2))
      const sorted = values.slice().sort((a, b) => a - b)
      const answer = medianOf(values)
      return mkQuestion(
        {
          skillId,
          level: L,
          qType: 'median_even',
          prompt_en: `What is the median of ${values.join(', ')}?`,
          prompt_de: `Was ist der Median von ${values.join(', ')}?`,
          answer,
          hint: `With six values there is no single middle one — take the two in the middle and find their halfway point.`,
          explanation: `In order: ${sorted.join(', ')}. The two middle values are ${sorted[2]} and ${sorted[3]}, and halfway between them is ${answer}.`,
          vocabDe: VOCAB_MEDIAN,
        },
        rng,
      )
    }
    case 5: {
      const repeated = rng.int(2, 20)
      const others = rng.sample([1, 3, 5, 7, 9, 11, 13, 15, 17, 21, 23, 25].filter((n) => n !== repeated), 3)
      const values = rng.shuffle([repeated, repeated, repeated, ...others])
      return mkQuestion(
        {
          skillId,
          level: L,
          qType: 'mode',
          prompt_en: `What is the mode of ${values.join(', ')}?`,
          prompt_de: `Was ist der Modalwert von ${values.join(', ')}?`,
          answer: repeated,
          hint: `The mode is the value that turns up most often.`,
          explanation: `${repeated} appears 3 times, more than any other value, so the mode is ${repeated}.`,
          vocabDe: VOCAB_MODE,
        },
        rng,
      )
    }
    case 6: {
      const values = rng.shuffle(Array.from({ length: 6 }, () => rng.int(3, 90)))
      const answer = Math.max(...values) - Math.min(...values)
      return mkQuestion(
        {
          skillId,
          level: L,
          qType: 'range',
          prompt_en: `What is the range of ${values.join(', ')}?`,
          prompt_de: `Wie groß ist die Spannweite von ${values.join(', ')}?`,
          answer,
          hint: `The range is the biggest value take away the smallest.`,
          explanation: `The biggest is ${Math.max(...values)} and the smallest is ${Math.min(...values)}. ${Math.max(...values)} − ${Math.min(...values)} = ${answer}.`,
          vocabDe: VOCAB_RANGE,
        },
        rng,
      )
    }
    case 7: {
      const values = rng.shuffle(Array.from({ length: 5 }, () => rng.int(2, 40)))
      const which = rng.pick(['mean', 'median', 'range'] as const)
      const answer = which === 'mean' ? round(values.reduce((a, b) => a + b, 0) / values.length) : which === 'median' ? medianOf(values) : Math.max(...values) - Math.min(...values)
      const others = [round(values.reduce((a, b) => a + b, 0) / values.length), medianOf(values), Math.max(...values) - Math.min(...values), Math.max(...values)]
      return mkQuestion(
        {
          skillId,
          level: L,
          qType: `choose_statistic_${which}`,
          prompt_en: `For the numbers ${values.join(', ')}, what is the ${which}?`,
          prompt_de: `Wie groß ist bei den Zahlen ${values.join(', ')} ${which === 'mean' ? 'der Mittelwert' : which === 'median' ? 'der Median' : 'die Spannweite'}?`,
          answer,
          answerType: 'choice',
          choices: choicesFrom(answer, others.filter((o) => o !== answer), rng),
          hint: `Mean = share it out. Median = middle one in order. Range = biggest minus smallest.`,
          explanation: `The ${which} is ${answer}. (Mean ${round(values.reduce((a, b) => a + b, 0) / values.length)}, median ${medianOf(values)}, range ${Math.max(...values) - Math.min(...values)}.)`,
          vocabDe: [...VOCAB_MEAN, ...VOCAB_MEDIAN],
        },
        rng,
      )
    }
    case 8: {
      const n = rng.pick([4, 5])
      const target = rng.int(6, 25)
      const known = Array.from({ length: n - 1 }, () => rng.int(2, target * 2))
      const missing = target * n - known.reduce((a, b) => a + b, 0)
      if (missing < 1 || missing > 99) return generate(L, rng)
      return mkQuestion(
        {
          skillId,
          level: L,
          qType: 'missing_for_mean',
          prompt_en: `Four scores are ${known.join(', ')} and one more. If the mean of all ${n} is ${target}, what is the missing score?`,
          prompt_de: `Es gibt die Werte ${known.join(', ')} und einen weiteren. Wenn der Mittelwert aller ${n} Werte ${target} ist, welcher Wert fehlt?`,
          answer: missing,
          hint: `If the mean is ${target} across ${n} values, what must they all add up to?`,
          explanation: `All ${n} must total ${target} × ${n} = ${target * n}. The known ones add to ${known.reduce((a, b) => a + b, 0)}, so the missing one is ${target * n} − ${known.reduce((a, b) => a + b, 0)} = ${missing}.`,
          vocabDe: VOCAB_MEAN,
        },
        rng,
      )
    }
    case 9: {
      const values = meanSet(rng, 4, 20)
      const oldMean = values.reduce((a, b) => a + b, 0) / 4
      const added = rng.int(1, 40)
      const newMean = round((values.reduce((a, b) => a + b, 0) + added) / 5)
      return mkQuestion(
        {
          skillId,
          level: L,
          qType: 'mean_after_adding',
          prompt_en: `The numbers ${values.join(', ')} have a mean of ${round(oldMean)}. A new value of ${added} is added. What is the new mean?`,
          prompt_de: `Die Zahlen ${values.join(', ')} haben den Mittelwert ${round(oldMean)}. Ein neuer Wert ${added} kommt dazu. Wie groß ist der neue Mittelwert?`,
          answer: newMean,
          hint: `Find the new total, then divide by 5 instead of 4.`,
          explanation: `Old total ${values.reduce((a, b) => a + b, 0)}, plus ${added}, is ${values.reduce((a, b) => a + b, 0) + added}. Divided by 5 that is ${newMean}. Adding a value ${added > oldMean ? 'above' : 'below'} the old mean pulls the mean ${added > oldMean ? 'up' : 'down'}.`,
          vocabDe: VOCAB_MEAN,
        },
        rng,
      )
    }
    default: {
      const a = meanSet(rng, 4, 25)
      const b = meanSet(rng, 4, 25)
      const ma = a.reduce((x, y) => x + y, 0) / 4
      const mb = b.reduce((x, y) => x + y, 0) / 4
      if (ma === mb) return generate(L, rng)
      const answer = ma > mb ? 'Team A' : 'Team B'
      return mkQuestion(
        {
          skillId,
          level: L,
          qType: 'compare_datasets',
          prompt_en: `Team A scored ${a.join(', ')}. Team B scored ${b.join(', ')}. Which team has the higher mean score?`,
          prompt_de: `Team A hat ${a.join(', ')} erzielt, Team B ${b.join(', ')}. Welches Team hat den höheren Mittelwert?`,
          answer,
          answerType: 'choice',
          choices: rng.shuffle(['Team A', 'Team B']),
          hint: `Work out each team's mean separately, then compare.`,
          explanation: `Team A's mean is ${round(ma)} and Team B's is ${round(mb)}, so ${answer} is higher. Note the ranges differ too: A ${Math.max(...a) - Math.min(...a)}, B ${Math.max(...b) - Math.min(...b)}.`,
          vocabDe: [...VOCAB_MEAN, ...VOCAB_RANGE],
        },
        rng,
      )
    }
  }
}

export const skill: Skill = {
  id: 'statistics',
  name_en: 'Mean, Median, Mode & Range',
  name_de: 'Mittelwert, Median, Modalwert, Spannweite',
  kind: 'core',
  ladder,
  generate,
}
