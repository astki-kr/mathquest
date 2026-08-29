import type { Question, RNG, Skill } from '../types'
import { choicesFrom, lv, mkQuestion } from './helpers'

// Their strength. The ladder is allowed to get genuinely hard — this is the
// skill that carries confidence, so it should feel like real achievement.
export const ladder = [
  'Constant step up (+n)',
  'Constant step down (−n)',
  'Geometric (×n)',
  'Two operations alternating',
  'Step that itself increases',
  'Squares, cubes and powers',
  'Sum of the previous two',
  'Missing term in the middle',
  'Two interleaved series',
  'Describe the rule',
]

const VOCAB = ['die Reihe / die Folge', 'die Zahl']

function ask(
  skillId: string,
  L: number,
  qType: string,
  terms: (number | string)[],
  answer: number,
  hint: string,
  explanation: string,
  rng: RNG,
  distractors: number[] = [],
) {
  const shown = terms.join(', ')
  return mkQuestion(
    {
      skillId,
      level: L,
      qType,
      prompt_en: `What comes next?  ${shown}, ?`,
      prompt_de: `Wie geht die Reihe weiter?  ${shown}, ?`,
      answer,
      hint,
      explanation,
      vocabDe: VOCAB,
      choices: distractors.length ? choicesFrom(answer, distractors, rng) : undefined,
    },
    rng,
  )
}

export function generate(level: number, rng: RNG): Question {
  const L = lv(level)
  const skillId = 'series'

  switch (L) {
    case 1: {
      const start = rng.int(2, 20)
      const step = rng.int(2, 9)
      const terms = [0, 1, 2, 3].map((i) => start + i * step)
      return ask(skillId, L, 'series_add', terms, start + 4 * step,
        `How much does it go up by each time?`,
        `Each term goes up by ${step}. ${terms[3]} + ${step} = ${start + 4 * step}.`, rng)
    }
    case 2: {
      const step = rng.int(2, 9)
      const start = rng.int(40, 90)
      const terms = [0, 1, 2, 3].map((i) => start - i * step)
      return ask(skillId, L, 'series_sub', terms, start - 4 * step,
        `How much does it go down by each time?`,
        `Each term goes down by ${step}. ${terms[3]} − ${step} = ${start - 4 * step}.`, rng)
    }
    case 3: {
      const ratio = rng.pick([2, 3, 4, 5])
      const start = rng.int(1, 5)
      const terms = [0, 1, 2, 3].map((i) => start * ratio ** i)
      return ask(skillId, L, 'series_geometric', terms, start * ratio ** 4,
        `Each term is multiplied by the same number. What is it?`,
        `Each term is ${ratio} times the one before. ${terms[3]} × ${ratio} = ${start * ratio ** 4}.`, rng)
    }
    case 4: {
      const add = rng.int(2, 9)
      const mul = rng.pick([2, 3])
      const start = rng.int(2, 6)
      // Alternates: ×mul, +add, ×mul, +add, ...
      const terms = [start]
      for (let i = 0; i < 4; i++) terms.push(i % 2 === 0 ? terms[i] * mul : terms[i] + add)
      const shown = terms.slice(0, 4)
      return ask(skillId, L, 'series_alternating', shown, terms[4],
        `Two different things are happening, taking turns.`,
        `The rule alternates: × ${mul}, then + ${add}. After ${shown[3]} it is a ${shown.length % 2 === 0 ? '×' : '+'} step, giving ${terms[4]}.`, rng)
    }
    case 5: {
      const start = rng.int(1, 8)
      const firstStep = rng.int(1, 4)
      const terms = [start]
      for (let i = 0; i < 4; i++) terms.push(terms[i] + firstStep + i)
      const shown = terms.slice(0, 4)
      return ask(skillId, L, 'series_growing_step', shown, terms[4],
        `The gaps are not all the same. Look at how the gaps change.`,
        `The gaps are ${firstStep}, ${firstStep + 1}, ${firstStep + 2}, then ${firstStep + 3}. ${shown[3]} + ${firstStep + 3} = ${terms[4]}.`, rng)
    }
    case 6: {
      const kind = rng.pick(['squares', 'cubes', 'powers'] as const)
      const start = rng.int(1, 4)
      const idx = [0, 1, 2, 3].map((i) => start + i)
      if (kind === 'squares') {
        const terms = idx.map((n) => n * n)
        const nextN = start + 4
        return ask(skillId, L, 'series_squares', terms, nextN * nextN,
          `These are all a number multiplied by itself.`,
          `They are square numbers: ${idx.map((n) => `${n}²=${n * n}`).join(', ')}. Next is ${nextN}² = ${nextN * nextN}.`, rng)
      }
      if (kind === 'cubes') {
        const terms = idx.map((n) => n ** 3)
        const nextN = start + 4
        return ask(skillId, L, 'series_cubes', terms, nextN ** 3,
          `Each one is a number multiplied by itself three times.`,
          `They are cube numbers: ${idx.map((n) => `${n}³=${n ** 3}`).join(', ')}. Next is ${nextN}³ = ${nextN ** 3}.`, rng)
      }
      const base = rng.pick([2, 3])
      const terms = [1, 2, 3, 4].map((n) => base ** n)
      return ask(skillId, L, 'series_powers', terms, base ** 5,
        `Each term is a power of the same small number.`,
        `They are powers of ${base}: ${base}¹, ${base}², ${base}³, ${base}⁴. Next is ${base}⁵ = ${base ** 5}.`, rng)
    }
    case 7: {
      const a = rng.int(1, 4)
      const b = rng.int(a, a + 4)
      const terms = [a, b]
      for (let i = 0; i < 4; i++) terms.push(terms[terms.length - 1] + terms[terms.length - 2])
      const shown = terms.slice(0, 5)
      return ask(skillId, L, 'series_fibonacci', shown, terms[5],
        `Try adding two terms together to get the next one.`,
        `Each term is the sum of the two before it. ${shown[3]} + ${shown[4]} = ${terms[5]}.`, rng)
    }
    case 8: {
      const start = rng.int(3, 15)
      const step = rng.int(3, 12)
      const terms = [0, 1, 2, 3, 4].map((i) => start + i * step)
      const hidden = rng.int(1, 3)
      const shown = terms.map((t, i) => (i === hidden ? '?' : t))
      return mkQuestion(
        {
          skillId,
          level: L,
          qType: 'series_missing_middle',
          prompt_en: `What is the missing number?  ${shown.join(', ')}`,
          prompt_de: `Welche Zahl fehlt?  ${shown.join(', ')}`,
          answer: terms[hidden],
          hint: `You can work from either side. What is the step between the terms you can see?`,
          explanation: `The step is ${step} each time, so the gap holds ${terms[hidden]}.`,
          vocabDe: VOCAB,
        },
        rng,
      )
    }
    case 9: {
      const aStart = rng.int(1, 5)
      const aStep = rng.int(2, 4)
      const bStart = rng.int(6, 12)
      const bStep = rng.pick([5, 10, 12, 15])
      // Interleave A and B; the answer is the next B term.
      const terms: number[] = []
      for (let i = 0; i < 4; i++) {
        terms.push(aStart + i * aStep)
        if (i < 3) terms.push(bStart + i * bStep)
      }
      const answer = bStart + 3 * bStep
      return ask(skillId, L, 'series_interleaved', terms, answer,
        `Try reading every other number. There may be two patterns taking turns.`,
        `There are two patterns taking turns: ${[0, 1, 2, 3].map((i) => aStart + i * aStep).join(', ')} and ${[0, 1, 2, 3].map((i) => bStart + i * bStep).join(', ')}. The next one belongs to the second pattern: ${answer}.`,
        rng)
    }
    default: {
      // Describe the rule, not the next term. Graded as multiple choice so the
      // answer stays checkable without natural-language marking.
      const kind = rng.pick(['double_add', 'square_plus', 'triple_minus'] as const)
      const start = rng.int(1, 5)
      let terms: number[] = []
      let correct = ''
      let wrong: string[] = []
      if (kind === 'double_add') {
        const add = rng.int(1, 4)
        terms = [start]
        for (let i = 0; i < 4; i++) terms.push(terms[i] * 2 + add)
        correct = `Double it, then add ${add}`
        wrong = [`Add ${add}, then double it`, `Double it`, `Add ${add} each time`]
      } else if (kind === 'square_plus') {
        const add = rng.int(0, 3)
        terms = [1, 2, 3, 4, 5].map((n) => n * n + add)
        correct = add === 0 ? `Square numbers` : `Square numbers, plus ${add}`
        wrong = [`Add 2 each time`, `The gaps go up by 1 each time`, `Double the number before`]
      } else {
        const sub = rng.int(1, 5)
        terms = [start + 5]
        for (let i = 0; i < 4; i++) terms.push(terms[i] * 3 - sub)
        correct = `Multiply by 3, then subtract ${sub}`
        wrong = [`Subtract ${sub}, then multiply by 3`, `Multiply by 3`, `Multiply by 2, then add ${sub}`]
      }
      return mkQuestion(
        {
          skillId,
          level: L,
          qType: `series_rule_${kind}`,
          prompt_en: `What is the rule for this series?  ${terms.join(', ')}`,
          prompt_de: `Welche Regel steckt hinter dieser Folge?  ${terms.join(', ')}`,
          answer: correct,
          answerType: 'choice',
          choices: choicesFrom(correct, wrong, rng),
          hint: `Check your rule against every pair, not just the first one.`,
          explanation: `The rule is: ${correct}. Check it: ${terms[0]} → ${terms[1]} → ${terms[2]} all follow it.`,
          vocabDe: VOCAB,
        },
        rng,
      )
    }
  }
}

export const skill: Skill = {
  id: 'series',
  name_en: 'Series & Patterns',
  name_de: 'Reihen und Muster',
  kind: 'strength',
  ladder,
  generate,
}
