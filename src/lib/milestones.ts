import type { SaveState } from '../types'
import { SKILL_IDS, getSkill } from '../skills'

export interface Milestone {
  id: string
  title: string
  detail: string
  /** Collectible card icon. */
  icon: string
  earned: (save: SaveState) => boolean
}

export const MILESTONES: Milestone[] = [
  { id: 'first_level_5', title: 'Level 5', icon: '🌱', detail: 'Reached level 5 in a skill', earned: (s) => SKILL_IDS.some((id) => s.skills[id].highWaterMark >= 5) },
  { id: 'first_level_8', title: 'Level 8', icon: '🌳', detail: 'Reached level 8 in a skill', earned: (s) => SKILL_IDS.some((id) => s.skills[id].highWaterMark >= 8) },
  { id: 'level_10', title: 'Top of the ladder', icon: '🏔️', detail: 'Reached level 10 in a skill', earned: (s) => SKILL_IDS.some((id) => s.skills[id].highWaterMark >= 10) },
  { id: 'streak_7', title: '7-day streak', icon: '🔥', detail: 'Practised seven days running', earned: (s) => s.streak.longest >= 7 },
  { id: 'streak_30', title: '30-day streak', icon: '☄️', detail: 'Practised thirty days running', earned: (s) => s.streak.longest >= 30 },
  { id: 'german_10', title: '10 German words', icon: '🇩🇪', detail: 'Learned ten German maths words', earned: (s) => Object.keys(s.vocab).length >= 10 },
  { id: 'german_all', title: 'Wörterbuch complete', icon: '📖', detail: 'Learned every German word in the book', earned: (s) => Object.keys(s.vocab).length >= 30 },
  { id: 'series_50', title: '50 series questions', icon: '🔢', detail: 'Answered fifty series questions', earned: (s) => s.events.filter((e) => e.skillId === 'series').length >= 50 },
  { id: 'questions_500', title: '500 questions', icon: '🎯', detail: 'Answered five hundred questions', earned: (s) => s.totals.questions >= 500 },
  { id: 'all_level_4', title: 'Broad base', icon: '🧭', detail: 'Every skill at level 4 or above', earned: (s) => SKILL_IDS.every((id) => s.skills[id].highWaterMark >= 4) },
  { id: 'word_problems_5', title: 'Word problems level 5', icon: '📚', detail: 'Reached level 5 in word problems', earned: (s) => s.skills.word_problems.highWaterMark >= 5 },
  { id: 'deduction_5', title: 'Deduction level 5', icon: '🕵️', detail: 'Reached level 5 in logic and deduction', earned: (s) => s.skills.deduction.highWaterMark >= 5 },
  { id: 'kenken_5', title: 'KenKen level 5', icon: '🧩', detail: 'Reached level 5 in KenKen', earned: (s) => s.skills.kenken.highWaterMark >= 5 },
  { id: 'kenken_10', title: 'KenKen master', icon: '🏆', detail: 'Reached level 10 in KenKen', earned: (s) => s.skills.kenken.highWaterMark >= 10 },
]

/** Returns the milestones newly unlocked by this save, and records them. */
export function checkMilestones(save: SaveState): Milestone[] {
  const fresh = MILESTONES.filter((m) => !save.milestones.includes(m.id) && m.earned(save))
  for (const m of fresh) save.milestones.push(m.id)
  return fresh
}

export function rankFor(xp: number): string {
  const ranks = [
    [0, 'Beginner'],
    [200, 'Explorer'],
    [600, 'Problem Solver'],
    [1500, 'Number Wrangler'],
    [3000, 'Pattern Hunter'],
    [6000, 'Mathematician'],
    [12000, 'Grandmaster'],
  ] as const
  let name: string = ranks[0][1]
  for (const [threshold, label] of ranks) if (xp >= threshold) name = label
  return name
}

/** XP still needed for the next rank, or null at the top. */
export function nextRank(xp: number): { label: string; at: number } | null {
  const ranks: [number, string][] = [
    [200, 'Explorer'],
    [600, 'Problem Solver'],
    [1500, 'Number Wrangler'],
    [3000, 'Pattern Hunter'],
    [6000, 'Mathematician'],
    [12000, 'Grandmaster'],
  ]
  for (const [at, label] of ranks) if (xp < at) return { label, at }
  return null
}

export function skillName(id: string): string {
  return getSkill(id).name_en
}
