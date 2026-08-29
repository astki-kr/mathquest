import type { Question, RNG, Skill } from '../types'
import { choicesFrom, ITEMS, lv, mkQuestion, NAMES, round, twoChoice } from './helpers'

// A weak area, so this ladder changes the *format*, not just the numbers.
// Levels 1-3 are two-option multiple choice (no-fail mode), the scaffold on
// levels 3-5 fades from always-shown to gone, and the arithmetic stays well
// inside what they can already do mentally.
export const ladder = [
  'One step, one operation',
  'One step, with an extra number to ignore',
  'Two steps, first step shown',
  'Two steps, first step on request',
  'Two steps, no scaffold',
  'Match the question to the answer',
  'What information is missing?',
  'Two steps with fractions or percentages',
  'Three steps',
  'Multi-step with a distractor and an estimate check',
]

const VOCAB = ['zusammen', 'mehr als / weniger als']
const SLOW = 1.6 // reading takes time; never let that read as "not fast enough"

export function generate(level: number, rng: RNG): Question {
  const L = lv(level)
  const skillId = 'word_problems'
  const name = rng.pick(NAMES)
  const name2 = rng.pick(NAMES.filter((n) => n !== name))
  const item = rng.pick(ITEMS)

  switch (L) {
    case 1: {
      const a = rng.int(12, 40)
      const b = rng.int(5, 20)
      const plus = rng.bool()
      const answer = plus ? a + b : a - b
      return mkQuestion(
        {
          skillId, level: L, qType: plus ? 'one_step_add' : 'one_step_sub',
          prompt_en: plus
            ? `${name} has ${a} ${item.en}. ${name2} gives ${name} ${b} more. How many does ${name} have now?`
            : `${name} has ${a} ${item.en} and gives ${b} to ${name2}. How many are left?`,
          prompt_de: plus
            ? `${name} hat ${a} ${item.de}. ${name2} gibt ${name} ${b} dazu. Wie viele hat ${name} jetzt?`
            : `${name} hat ${a} ${item.de} und gibt ${b} an ${name2}. Wie viele bleiben übrig?`,
          answer,
          answerType: 'choice',
          choices: twoChoice(answer, plus ? a - b : a + b, rng),
          hint: `${plus ? 'Getting more means the number goes up' : 'Giving away means the number goes down'} — so this is ${plus ? 'an addition' : 'a subtraction'}.`,
          explanation: `${a} ${plus ? '+' : '−'} ${b} = ${answer}. The words "${plus ? 'gives more' : 'gives away'}" tell you which way to go.`,
          vocabDe: VOCAB, thresholdMultiplier: SLOW,
        }, rng)
    }
    case 2: {
      const a = rng.int(20, 60)
      const b = rng.int(5, 19)
      const noise = rng.int(2, 9)
      const answer = a - b
      return mkQuestion(
        {
          skillId, level: L, qType: 'one_step_with_distractor',
          prompt_en: `${name} has ${a} ${item.en} in ${noise} boxes. ${name} gives ${b} ${item.en} away. How many ${item.en} does ${name} have left?`,
          prompt_de: `${name} hat ${a} ${item.de} in ${noise} Kisten. ${name} gibt ${b} ${item.de} weg. Wie viele ${item.de} bleiben übrig?`,
          answer,
          answerType: 'choice',
          choices: twoChoice(answer, a - b - noise, rng),
          hint: `The question asks about ${item.en}, not boxes. Which numbers do you actually need?`,
          explanation: `You only need ${a} and ${b}: ${a} − ${b} = ${answer}. The ${noise} boxes are extra information the question does not ask about.`,
          vocabDe: VOCAB, thresholdMultiplier: SLOW,
        }, rng)
    }
    case 3:
    case 4:
    case 5: {
      // Two steps: give away a fraction, then buy more.
      const den = rng.pick([2, 3, 4])
      const start = den * rng.int(4, 12)
      const givenAway = start / den
      const bought = rng.int(4, 15)
      const answer = start - givenAway + bought
      const steps = [
        {
          prompt_en: `How many ${item.en} did ${name} give away?`,
          prompt_de: `Wie viele ${item.de} hat ${name} weggegeben?`,
          answer: givenAway,
        },
        {
          prompt_en: `How many does ${name} have now?`,
          prompt_de: `Wie viele hat ${name} jetzt?`,
          answer,
        },
      ]
      return mkQuestion(
        {
          skillId, level: L, qType: 'two_step_fraction_then_add',
          prompt_en: `${name} has ${start} ${item.en}. ${name} gives 1/${den} of them to ${name2}, then buys ${bought} more. How many ${item.en} now?`,
          prompt_de: `${name} hat ${start} ${item.de}. ${name} gibt 1/${den} davon an ${name2} und kauft dann ${bought} dazu. Wie viele ${item.de} sind es jetzt?`,
          answer,
          // Level 3 is still no-fail; from level 4 they type the answer.
          answerType: L === 3 ? 'choice' : 'numeric',
          choices: L === 3 ? twoChoice(answer, start - givenAway - bought, rng) : undefined,
          hint: `Start by working out how many ${name} gave away: 1/${den} of ${start}.`,
          explanation: `1/${den} of ${start} is ${givenAway}, so ${name} has ${start} − ${givenAway} = ${start - givenAway}. Then ${start - givenAway} + ${bought} = ${answer}.`,
          steps,
          vocabDe: ['zusammen', 'der Bruch'], thresholdMultiplier: SLOW,
        }, rng)
    }
    case 6: {
      // Given a story and an answer, pick the question that produces it.
      const per = rng.int(4, 9)
      const groups = rng.int(3, 8)
      const total = per * groups
      const correct = `How many ${item.en} are there altogether?`
      return mkQuestion(
        {
          skillId, level: L, qType: 'match_the_question',
          prompt_en: `${name} has ${groups} bags with ${per} ${item.en} in each. The answer is ${total}. Which question was being asked?`,
          prompt_de: `${name} hat ${groups} Beutel mit je ${per} ${item.de}. Die Antwort ist ${total}. Welche Frage wurde gestellt?`,
          answer: correct,
          answerType: 'choice',
          choices: choicesFrom(correct, [
            `How many bags are there?`,
            `How many more ${item.en} are in one bag than another?`,
            `How many ${item.en} are left after giving one bag away?`,
          ], rng),
          hint: `Work out what ${groups} × ${per} means in the story.`,
          explanation: `${groups} × ${per} = ${total}, which counts every ${item.en} in every bag — so the question was asking for the total altogether.`,
          vocabDe: VOCAB, thresholdMultiplier: SLOW,
        }, rng)
    }
    case 7: {
      const per = rng.int(3, 9)
      const correct = `How many boxes there are`
      return mkQuestion(
        {
          skillId, level: L, qType: 'whats_missing',
          prompt_en: `${name} packs ${per} ${item.en} into each box and wants to know how many ${item.en} were packed in total. What else do you need to know?`,
          prompt_de: `${name} packt ${per} ${item.de} in jede Kiste und will wissen, wie viele ${item.de} insgesamt eingepackt wurden. Was musst du noch wissen?`,
          answer: correct,
          answerType: 'choice',
          choices: choicesFrom(correct, [
            `How big each box is`,
            `How long the packing took`,
            `How many ${item.en} ${name} started with`,
          ], rng),
          hint: `You know how many go in one box. What would you multiply that by?`,
          explanation: `To get the total you multiply ${per} by the number of boxes — so the number of boxes is the missing piece. The other facts do not change the total.`,
          vocabDe: VOCAB, thresholdMultiplier: SLOW,
        }, rng)
    }
    case 8: {
      const price = rng.pick([40, 60, 80, 120, 200])
      const pct = rng.pick([10, 20, 25, 50])
      const extra = rng.int(5, 25)
      const discount = round((pct / 100) * price)
      const answer = price - discount + extra
      return mkQuestion(
        {
          skillId, level: L, qType: 'two_step_percent',
          prompt_en: `A game costs €${price}. It is reduced by ${pct}%. ${name} also buys a case for €${extra}. How much is that altogether?`,
          prompt_de: `Ein Spiel kostet €${price}. Es wird um ${pct}% reduziert. ${name} kauft außerdem eine Hülle für €${extra}. Wie viel ist das zusammen?`,
          answer,
          hint: `Find ${pct}% of €${price} first, take it off, and only then add the case.`,
          explanation: `${pct}% of ${price} is ${discount}, so the game costs ${price} − ${discount} = ${price - discount}. Adding the case: ${price - discount} + ${extra} = ${answer}.`,
          vocabDe: ['zusammen', 'das Prozent'], thresholdMultiplier: SLOW,
        }, rng)
    }
    case 9: {
      const per = rng.int(6, 12)
      const groups = rng.int(4, 9)
      const given = rng.int(5, 20)
      const found = rng.int(3, 15)
      const answer = per * groups - given + found
      return mkQuestion(
        {
          skillId, level: L, qType: 'three_step',
          prompt_en: `${name} has ${groups} packs of ${per} ${item.en}. ${name} gives ${given} to ${name2}, then finds ${found} more. How many ${item.en} does ${name} have?`,
          prompt_de: `${name} hat ${groups} Packungen mit je ${per} ${item.de}. ${name} gibt ${given} an ${name2} und findet dann noch ${found}. Wie viele ${item.de} hat ${name}?`,
          answer,
          hint: `Three steps: how many to start with, then take away, then add.`,
          explanation: `${groups} × ${per} = ${per * groups}. Then ${per * groups} − ${given} = ${per * groups - given}. Then + ${found} = ${answer}.`,
          vocabDe: VOCAB, thresholdMultiplier: SLOW,
        }, rng)
    }
    default: {
      const per = rng.int(11, 24)
      const groups = rng.int(4, 8)
      const noise = rng.int(2, 6)
      const given = rng.int(10, 30)
      const answer = per * groups - given
      const estimate = Math.round((per / 10) * 10) * groups
      return mkQuestion(
        {
          skillId, level: L, qType: 'multi_step_estimate_check',
          prompt_en: `${name} has ${groups} boxes with ${per} ${item.en} in each, kept on ${noise} shelves. ${name} gives ${given} away. Estimate first: the answer should be near ${estimate} − ${given}. Now work out exactly how many are left.`,
          prompt_de: `${name} hat ${groups} Kisten mit je ${per} ${item.de} auf ${noise} Regalen. ${name} gibt ${given} weg. Schätze zuerst: die Antwort liegt bei etwa ${estimate} − ${given}. Rechne nun genau aus, wie viele übrig bleiben.`,
          answer,
          hint: `The shelves do not matter. Work out the total first, then subtract, and check your answer is near the estimate.`,
          explanation: `${groups} × ${per} = ${per * groups}, then − ${given} = ${answer}. The ${noise} shelves are a distractor. The estimate of about ${estimate - given} confirms the answer is sensible.`,
          vocabDe: VOCAB, thresholdMultiplier: SLOW,
        }, rng)
    }
  }
}

export const skill: Skill = {
  id: 'word_problems',
  name_en: 'Word Problems',
  name_de: 'Textaufgaben',
  kind: 'weak',
  ladder,
  generate,
  gated: true,
}
