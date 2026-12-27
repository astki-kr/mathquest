// Core domain types. Everything the engine touches is defined here.

export type Lang = 'en' | 'de'
export type Mode = 'daily' | 'quick' | 'topic' | 'puzzle'
export type AnswerType = 'numeric' | 'choice' | 'text' | 'grid' | 'crossmath'

/** A scaffold sub-step, used by the word-problem ladder at levels 3-5. */
export interface ScaffoldStep {
  prompt_en: string
  prompt_de: string
  answer: string | number
}

/** One group of cells that share a target, used by the KenKen generator. */
export interface KenKenCage {
  /** [row, col], zero-indexed. */
  cells: [number, number][]
  /** '' marks a single-cell "given" — the clue is just the value itself. */
  op: '+' | '-' | '×' | '÷' | ''
  target: number
}

export interface KenKenPuzzle {
  size: number
  cages: KenKenCage[]
}

/** One cell in a CrossMath grid. */
export interface CrossMathCell {
  kind: 'number' | 'op' | 'blank'
  /** For kind 'number': the solution value. For kind 'op': '+' | '-' | '×' | '÷' | '='. */
  value: number | string
  /** For kind 'number' only: shown to the child, or theirs to fill in. */
  given: boolean
}

export interface CrossMathPuzzle {
  size: number
  cells: CrossMathCell[][]
}

export interface Question {
  id: string
  skillId: string
  level: number
  prompt_en: string
  /** Always provided, even when the question is served in English. */
  prompt_de: string
  answer: string | number
  answerType: AnswerType
  /** For multiple choice. Distractors are always plausible errors. */
  choices?: string[]
  /** Shown after the first wrong attempt, and behind "Give me a clue". */
  hint?: string
  /** Child-friendly method, shown when the answer is revealed. */
  explanation: string
  /** German terms this question introduces. */
  vocabDe?: string[]
  fastThresholdMs: number
  /**
   * Generator variant, e.g. 'reverse_percent'. Not in the spec's Question
   * shape but required by QuestionEvent, so it is carried on the question
   * rather than being re-derived later.
   */
  qType: string
  /** Word problems levels 3-5: the visible breakdown. */
  steps?: ScaffoldStep[]
  /** KenKen only. `answer` is the flattened solution, row-major, e.g. "1234...". */
  grid?: KenKenPuzzle
  /** CrossMath only. `answer` is the blank values, reading order, comma-joined. */
  crossmath?: CrossMathPuzzle
}

export interface RNG {
  /** Float in [0, 1). */
  next(): number
  /** Integer in [min, max], inclusive. */
  int(min: number, max: number): number
  pick<T>(items: readonly T[]): T
  /** n distinct picks; falls back to fewer if the pool is small. */
  sample<T>(items: readonly T[], n: number): T[]
  shuffle<T>(items: readonly T[]): T[]
  bool(p?: number): boolean
}

export type Generator = (level: number, rng: RNG) => Question

export interface Skill {
  id: string
  name_en: string
  name_de: string
  /** Strength skills anchor confidence; weak skills get scaffolding. */
  kind: 'strength' | 'core' | 'weak'
  /** Excluded from the time-boxed modes (Quick Session, Daily Challenge). */
  slow?: boolean
  /** Levels 1-10, one line each, shown on the skill map ladder. */
  ladder: string[]
  generate: Generator
  /**
   * Weak skills promote more slowly (4 consecutive correct, not 3) and are
   * gated out of Quick Sessions until three other skills reach level 4.
   */
  gated?: boolean
}

export interface Answer {
  /**
   * First-attempt correctness. This is the honest signal the engine places
   * difficulty from — their *visible* experience is the rosier two-attempt one.
   */
  correct: boolean
  /**
   * Eventually correct, i.e. right on the second attempt. A second-attempt
   * -correct is a partial success: it never counts toward demotion, but it
   * does not earn promotion either.
   */
  resolved: boolean
  ms: number
  level: number
  timestamp: number
  lang: Lang
}

export interface SkillState {
  skillId: string
  level: number
  levelProgress: number
  /** Rolling last 8 answers for this skill. */
  window: Answer[]
  dueAt: number | null
  srsStage: number
  totalSeen: number
  totalCorrect: number
  /** A skill never demotes below highWaterMark - 2. */
  highWaterMark: number
  /** Questions parked for review, oldest first. */
  reviewQueue: ReviewItem[]
}

export interface ReviewItem {
  qType: string
  /** Level at which it was missed; review is served one level below this. */
  missedAtLevel: number
  stage: number
  dueAt: number
  /** For "3 questions later" same-session reviews. */
  dueAfterQuestions?: number
}

export interface QuestionEvent {
  t: number
  skillId: string
  level: number
  lang: Lang
  firstTryCorrect: boolean
  secondTryCorrect: boolean | null
  hintUsed: boolean
  ms: number
  mode: Mode
  qType: string
}

export interface StreakState {
  current: number
  longest: number
  /** ISO date (YYYY-MM-DD) of the last completed daily challenge. */
  lastCompleted: string
  freezes: number
}

export interface DailyLogEntry {
  mode: string
  correct: number
  total: number
  ms: number
}

export interface VocabState {
  introduced: number
  seen: number
  missed: number
}

/** Lifetime totals, kept apart from the event log so trimming loses nothing. */
export interface Totals {
  questions: number
  firstTryCorrect: number
  hints: number
  ms: number
  sessions: number
  deQuestions: number
  deReserved: number
}

export interface SaveState {
  version: 1
  skills: Record<string, SkillState>
  streak: StreakState
  dailyLog: Record<string, DailyLogEntry>
  vocab: Record<string, VocabState>
  xp: number
  milestones: string[]
  events: QuestionEvent[]
  totals: Totals
  /** Level snapshots for the "level over time" chart, one per skill per day. */
  levelHistory: Record<string, Record<string, number>>
  lastBackupAt: number
  createdAt: number
}
