import type {
  Answer,
  Lang,
  Mode,
  Question,
  QuestionEvent,
  SaveState,
  SkillState,
} from '../types'
import { GATED_SKILLS, PUZZLE_SKILLS, SKILL_IDS, STRENGTH_SKILLS, generateQuestion, getSkill } from '../skills'
import { initialSkillState, masteredLevel, recordAnswer } from './adaptive'
import { advanceReview, dueReviews, reviewLevel, scheduleReview } from './srs'
import { GERMAN_EVERY, MAX_NEW_TERMS_PER_DAY, VOCAB_BY_DE } from '../i18n/vocab'
import { clamp, isoDate } from '../lib/util'

export type Bucket =
  | 'confidence'
  | 'due'
  | 'stretch'
  | 'strength'
  | 'recovery'
  | 'closer'
  /** Daily Challenge's guaranteed opener: always series, a liked confidence anchor. */
  | 'series_opener'

export interface SessionConfig {
  mode: Mode
  /** 0 means endless (topic practice only). */
  length: number
  topicSkillId?: string
  /**
   * Serve this exact level throughout, bypassing the usual "at or just below
   * current level" confidence steering — a free-play choice (e.g. "give me a
   * 5x5 KenKen") rather than the adaptive engine's own pacing. The frontier
   * -probe rule already means this cannot be gamed: a pinned level below the
   * stored one is simply ignored for promotion/demotion, and one at or above
   * it counts normally, exactly as if the engine had chosen to serve it.
   */
  pinnedLevel?: number
}

export interface ServedQuestion {
  question: Question
  bucket: Bucket
  lang: Lang
  /** Terms to show as glossary cards before this question. */
  introduceTerms: string[]
  /** 1-based, for "question 3 of 12". */
  position: number
}

export interface SubmitInput {
  firstTryCorrect: boolean
  /** null when the first attempt was already correct. */
  secondTryCorrect: boolean | null
  hintUsed: boolean
  ms: number
}

export interface SubmitResult {
  /** A German question got wrong is re-served in English, not marked wrong. */
  reservedInEnglish: boolean
  levelUp: { skillId: string; to: number } | null
  xpEarned: number
  /** True when the answer counted as right for XP and the session. */
  counted: boolean
}

export interface SessionSummary {
  mode: Mode
  correct: number
  total: number
  xp: number
  levelUps: { skillId: string; to: number }[]
  /** One specific line, never a score. */
  line: string
  ms: number
  newVocab: string[]
}

const ACCURACY_HIGH = 0.92
const ACCURACY_LOW = 0.78
const ACCURACY_FLOOR = 0.7
/**
 * The band the engine steers the *served* difficulty toward (spec 4.3). The
 * promotion rule on its own settles a learner near 80%, which is the standard
 * adaptive target and too harsh for this one, so the confidence band is
 * closed-loop: below target it drops further under their current level, above
 * target it moves back up. Levels still track ability via the promotion rules;
 * this only decides which rung gets served.
 */
const TARGET_LOW = 0.85
const TARGET_HIGH = 0.9
/** Cap on the extra questions used to guarantee a session ends on a win. */
const MAX_EXTRA_CLOSERS = 8

export class SessionEngine {
  save: SaveState
  config: SessionConfig

  private plan: Bucket[] = []
  private served: ServedQuestion[] = []
  private outcomes: { correct: boolean; resolved: boolean; skillId: string; level: number }[] = []
  private current: ServedQuestion | null = null

  private consecutiveMisses = 0
  private consecutiveCorrect = 0
  private recovery = false
  private floorMode = false
  private stretchBudget = 0
  private stretchAllowed = true
  private fastTrackUsed = false
  private levelUpSkills = new Set<string>()
  private levelUpEvents: { skillId: string; to: number }[] = []
  private extraClosers = 0
  private pendingRecoveryLevel: { skillId: string; level: number } | null = null
  private pendingReserve: ServedQuestion | null = null
  private newVocab: string[] = []
  private lastSkillId: string | null = null
  private xp = 0
  private startedAt = Date.now()

  constructor(save: SaveState, config: SessionConfig) {
    this.save = save
    this.config = config
    this.ensureSkillStates()
    this.plan = this.buildPlan()
    this.stretchBudget = this.plan.filter((b) => b === 'stretch').length
    this.priorAccuracy = recentAccuracy(save)
  }

  /** First-attempt accuracy over the last few sessions, used until this one has data. */
  private priorAccuracy: number

  // ---------------------------------------------------------------- planning

  private ensureSkillStates() {
    for (const id of SKILL_IDS) {
      if (!this.save.skills[id]) this.save.skills[id] = initialSkillState(id)
    }
  }

  private state(skillId: string): SkillState {
    return this.save.skills[skillId]
  }

  /**
   * Weak skills stay out of the auto-selected modes until three other skills
   * have reached level 4, so they never dominate their early experience. Topic
   * practice always allows them — there they have chosen the skill themselves.
   */
  private gateOpen(): boolean {
    const strong = SKILL_IDS.filter((id) => !GATED_SKILLS.includes(id) && this.state(id).level >= 4)
    return strong.length >= 3
  }

  private availableSkills(): string[] {
    // A single-skill Daily Challenge (the "daily KenKen") is chosen just as
    // deliberately as a topic, so it gets the same bypass.
    if (this.config.topicSkillId && (this.config.mode === 'topic' || this.config.mode === 'daily')) {
      return [this.config.topicSkillId]
    }
    // Puzzle Mode is opened deliberately, the same way a topic is chosen — so
    // deduction is exempt from the gate here too, not just in Topic Practice.
    if (this.config.mode === 'puzzle') return PUZZLE_SKILLS
    const open = this.gateOpen()
    const base = SKILL_IDS.filter((id) => open || !GATED_SKILLS.includes(id))
    // Quick Session and Daily Challenge run to a tight time budget; a 'slow'
    // skill (a multi-minute grid puzzle) has no business eating that budget
    // uninvited. Topic Practice and Puzzle Mode are both deliberately chosen,
    // so they are exempt, same reasoning as the gate above.
    if (this.config.mode === 'quick' || this.config.mode === 'daily') {
      return base.filter((id) => !getSkill(id).slow)
    }
    return base
  }

  private buildPlan(): Bucket[] {
    const { mode, length } = this.config
    if (mode === 'topic') {
      if (length === 0) return []
      const p: Bucket[] = new Array(length).fill('confidence')
      if (length >= 4 && this.config.pinnedLevel === undefined) p[1] = 'stretch'
      p[length - 1] = 'closer'
      return p
    }
    if (mode === 'daily') {
      if (this.config.topicSkillId) {
        // A single-skill daily (currently: KenKen). The skill's own level
        // persists across days exactly like everywhere else, so solving it
        // correctly over successive days promotes it the normal way — this
        // is what makes "the daily puzzle" progressively tougher, with no
        // special-cased logic of its own.
        if (length === 0) return []
        const p: Bucket[] = new Array(length).fill('confidence')
        p[length - 1] = 'closer'
        return p
      }
      // Opens on a guaranteed series question — never a weak-area word
      // problem, and a liked confidence anchor to start the day on — and
      // always closes at a mastered level.
      if (length <= 3) return ['series_opener', 'due', 'closer']
      return ['series_opener', 'stretch', 'due', 'confidence', 'closer']
    }
    if (mode === 'puzzle') {
      if (length === 0) return [] // endless
      // Same shape as Quick Session, scaled down to a 3-skill pool: an
      // opener and closer biased toward the strength skills (series/kenken,
      // since deduction is 'weak' and 'strength'-only buckets exclude it),
      // a couple of spaced-repetition reviews, and the rest confidence work
      // spread — by the usual no-repeat rule — across all three skills.
      const middleCount = Math.max(0, length - 3)
      const dueCount = Math.min(2, middleCount)
      const confidenceCount = middleCount - dueCount
      const middle: Bucket[] = [
        ...Array<Bucket>(dueCount).fill('due'),
        ...Array<Bucket>(confidenceCount).fill('confidence'),
      ]
      const plan: Bucket[] = ['strength', ...this.shuffle(middle), 'closer']
      plan.splice(Math.random() < 0.5 ? 1 : 2, 0, 'stretch')
      return plan
    }
    // Quick session: 3 due, 6 current-level, 2 strength, 1 stretch = 12.
    const middle: Bucket[] = [
      ...Array<Bucket>(3).fill('due'),
      ...Array<Bucket>(6).fill('confidence'),
    ]
    // The opener and the closer are the session's two strength questions.
    const plan: Bucket[] = ['strength', ...this.shuffle(middle), 'closer']
    // Stretch goes at position 2 or 3 (index 1 or 2) — early, never late.
    plan.splice(Math.random() < 0.5 ? 1 : 2, 0, 'stretch')
    return plan
  }

  private shuffle<T>(items: T[]): T[] {
    const out = items.slice()
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[out[i], out[j]] = [out[j], out[i]]
    }
    return out
  }

  // ---------------------------------------------------------------- steering

  /** First-attempt accuracy so far this session; partials count as half. */
  get rollingAccuracy(): number {
    if (this.outcomes.length === 0) return 1
    const score = this.outcomes.reduce((s, o) => s + (o.correct ? 1 : o.resolved ? 0.5 : 0), 0)
    return score / this.outcomes.length
  }

  /**
   * Accuracy the controller acts on: this session once it has enough answers
   * to mean anything, blended with recent history before that.
   */
  private steeringAccuracy(): number {
    const n = this.outcomes.length
    if (n === 0) return this.priorAccuracy
    const w = Math.min(1, n / 5)
    return w * this.rollingAccuracy + (1 - w) * this.priorAccuracy
  }

  /**
   * How far below their current level a confidence question is served.
   *
   * A share of them sit exactly *at* the level: those are the frontier probes
   * the promotion and demotion rules read, so the ladder always has signal.
   * The rest sit below it, and how far below is what holds the session inside
   * the 85-90% band.
   */
  private confidenceOffset(): number {
    const acc = this.steeringAccuracy()
    const probeRate = acc < TARGET_LOW ? 0.1 : acc > TARGET_HIGH ? 1 : 0.32
    if (Math.random() < probeRate) return 0
    if (acc < TARGET_LOW) return Math.random() < 0.5 ? 3 : 2
    if (acc > TARGET_HIGH) return 1
    return Math.random() < 0.5 ? 1 : 2
  }

  private steer() {
    if (this.outcomes.length < 3) return
    const acc = this.rollingAccuracy
    if (acc < ACCURACY_FLOOR) {
      // The engine has failed. Serve mastered-level questions to the end.
      this.floorMode = true
      this.stretchAllowed = false
    } else if (acc < ACCURACY_LOW) {
      this.stretchAllowed = false
    } else if (acc > ACCURACY_HIGH && this.stretchAllowed) {
      this.stretchBudget = Math.max(this.stretchBudget, 1)
    }
  }

  // ------------------------------------------------------------- question flow

  get position(): number {
    return this.outcomes.length
  }

  get plannedLength(): number {
    return this.plan.length
  }

  get isComplete(): boolean {
    if (this.pendingReserve) return false
    if (this.config.length === 0) return false // endless
    if (this.outcomes.length < this.plan.length) return false
    if (this.extraClosers >= MAX_EXTRA_CLOSERS) return true
    if (!this.endsOnAWin()) return false
    // A long session that has dropped under the floor keeps going on mastered
    // -level questions until it is back above it. Short sessions (a 3-question
    // daily) cannot be rescued this way without doubling their length, so for
    // those the guarantee is only that they end on a win.
    if (this.plan.length >= 8 && this.rollingAccuracy < ACCURACY_FLOOR) return false
    return true
  }

  /** The guardrail: the last thing they experience must be a win. */
  private endsOnAWin(): boolean {
    const last = this.outcomes[this.outcomes.length - 1]
    if (!last) return false
    if (!last.correct && !last.resolved) return false
    const st = this.state(last.skillId)
    return last.level <= masteredLevel(st) + 1
  }

  next(): ServedQuestion | null {
    if (this.pendingReserve) {
      const q = { ...this.pendingReserve, lang: 'en' as Lang, introduceTerms: [] }
      this.pendingReserve = null
      this.current = q
      this.served.push(q)
      return q
    }
    if (this.isComplete) {
      this.current = null
      return null
    }

    const bucket = this.nextBucket()
    const served = this.buildQuestion(bucket)
    this.current = served
    this.served.push(served)
    this.lastSkillId = served.question.skillId
    return served
  }

  private nextBucket(): Bucket {
    if (this.recovery || this.floorMode) return 'recovery'
    const idx = this.outcomes.length
    if (this.config.length === 0) {
      // Endless topic practice: an early stretch, then steady confidence.
      // A pinned level (free-play size choice) means every question should
      // sit at that exact difficulty — no stretch bump mixed in.
      return idx === 1 && this.stretchAllowed && this.config.pinnedLevel === undefined
        ? 'stretch'
        : 'confidence'
    }
    if (idx >= this.plan.length) {
      this.extraClosers++
      return 'closer'
    }
    const bucket = this.plan[idx]
    if (bucket === 'stretch' && (!this.stretchAllowed || this.stretchBudget <= 0)) return 'confidence'
    return bucket
  }

  private buildQuestion(bucket: Bucket): ServedQuestion {
    // A demotion is immediately followed by a question at the new lower level,
    // so the very next thing they see is winnable. Recovery mode outranks it —
    // if they have already missed twice, the demoted level is not easy enough.
    if (this.pendingRecoveryLevel && bucket !== 'recovery') {
      const { skillId, level } = this.pendingRecoveryLevel
      this.pendingRecoveryLevel = null
      return this.serve(skillId, level, 'recovery')
    }

    switch (bucket) {
      case 'due': {
        const hit = this.findDue()
        if (hit) return this.serve(hit.skillId, hit.level, 'due')
        return this.buildQuestion('confidence')
      }
      case 'stretch': {
        this.stretchBudget--
        const skillId = this.pickSkill({ excludeWeak: true, maxLevel: 9 })
        const level = this.config.pinnedLevel ?? clamp(this.state(skillId).level + 1, 1, 10)
        return this.serve(skillId, level, 'stretch')
      }
      case 'series_opener': {
        const st = this.state('series')
        const level = this.floorMode ? masteredLevel(st) : clamp(st.level - this.confidenceOffset(), 1, 10)
        // Reported as 'confidence' downstream — accuracy tracking, stretch
        // -bonus XP and the rest all key off the bucket label, and this
        // differs from an ordinary confidence question only in which skill
        // was picked, not in how it should be scored or steered.
        return this.serve('series', level, 'confidence')
      }
      case 'strength': {
        // Puzzle Mode (series + deduction) has exactly one likeable anchor:
        // series. Deduction is the weak skill the mode exists to scaffold in
        // gently, so it is excluded from the opener/closer bias.
        const skillId = this.pickSkill(
          this.config.mode === 'puzzle' ? { restrictTo: ['series'] } : { onlyStrength: true },
        )
        const st = this.state(skillId)
        return this.serve(skillId, clamp(masteredLevel(st) + (Math.random() < 0.5 ? 0 : 1), 1, 10), 'strength')
      }
      case 'recovery': {
        this.pendingRecoveryLevel = null
        // Not "a bit easier" — the bottom of the ladder, in whichever skill they
        // gets right most often. Three misses in a row is the failure this
        // whole mode exists to prevent, and a stored level can sit above their
        // true ability, so recovery trusts their hit rate instead of their level.
        const skillId = this.pickSkill({ onlyStrength: true, strongest: true })
        return this.serve(skillId, 1, 'recovery')
      }
      case 'closer': {
        const skillId = this.pickSkill(
          this.config.mode === 'puzzle' ? { restrictTo: ['series'] } : { excludeWeak: true, preferStrength: true },
        )
        const st = this.state(skillId)
        const level =
          this.config.pinnedLevel ?? clamp(masteredLevel(st) - this.extraClosers, 1, 10)
        return this.serve(skillId, level, 'closer')
      }
      default: {
        const skillId = this.pickSkill({ excludeWeak: this.outcomes.length === 0 })
        const st = this.state(skillId)
        // At or just below current level — the confidence band. A pinned
        // level (a free-play size choice) overrides this entirely.
        const level =
          this.config.pinnedLevel ??
          (this.floorMode ? masteredLevel(st) : clamp(st.level - this.confidenceOffset(), 1, 10))
        return this.serve(skillId, level, 'confidence')
      }
    }
  }

  private findDue(): { skillId: string; level: number } | null {
    const now = Date.now()
    const candidates = this.availableSkills()
      .map((id) => ({ id, items: dueReviews(this.state(id), now, this.outcomes.length) }))
      .filter((c) => c.items.length > 0 && c.id !== this.lastSkillId)
    if (candidates.length === 0) return null
    const chosen = candidates[Math.floor(Math.random() * candidates.length)]
    const item = chosen.items[0]
    return { skillId: chosen.id, level: reviewLevel(this.state(chosen.id), item) }
  }

  private pickSkill(opts: {
    onlyStrength?: boolean
    excludeWeak?: boolean
    preferStrength?: boolean
    strongest?: boolean
    maxLevel?: number
    /** Restrict to exactly this set, bypassing the kind-based filters below. */
    restrictTo?: string[]
  }): string {
    let pool = this.availableSkills()
    if (opts.restrictTo) {
      const restricted = pool.filter((id) => opts.restrictTo!.includes(id))
      if (restricted.length) pool = restricted
    } else if (opts.onlyStrength || opts.preferStrength) {
      const strong = pool.filter((id) => STRENGTH_SKILLS.includes(id))
      if (strong.length) pool = strong
    }
    if (opts.excludeWeak) {
      const nonWeak = pool.filter((id) => getSkill(id).kind !== 'weak')
      if (nonWeak.length) pool = nonWeak
    }
    if (opts.maxLevel !== undefined) {
      const under = pool.filter((id) => this.state(id).level <= opts.maxLevel!)
      if (under.length) pool = under
    }
    // No two consecutive questions from the same skill (topic mode aside).
    if (this.config.mode !== 'topic' && pool.length > 1 && this.lastSkillId) {
      const other = pool.filter((id) => id !== this.lastSkillId)
      if (other.length) pool = other
    } else if (this.config.mode !== 'topic' && pool.length === 1 && pool[0] === this.lastSkillId) {
      // Some earlier filter (restrictTo, or excludeWeak with only one
      // non-weak skill available — Puzzle Mode's series+deduction pool hits
      // this on both its 'stretch' and 'strength'/'closer' buckets) collapsed
      // the pool to exactly the skill just served. Rather than force the
      // repeat, widen back to the full available pool — but a repeat is still
      // the right call over reaching for a weak skill: if this call site
      // asked to avoid weak skills, that guardrail outranks "never repeat."
      // It only engages when a genuinely safe alternative exists; with
      // Puzzle Mode's current two skills there often isn't one, and the
      // repeat stands.
      const guardAgainstWeak = Boolean(opts.excludeWeak || opts.restrictTo)
      const broader = this.availableSkills().filter(
        (id) => id !== this.lastSkillId && (!guardAgainstWeak || getSkill(id).kind !== 'weak'),
      )
      if (broader.length) pool = broader
    }
    if (opts.strongest) {
      // Demonstrated success rate, not the level reached. A level can sit
      // above their true ability; their hit rate cannot.
      const rate = (id: string) => {
        const st = this.state(id)
        return st.totalSeen < 3 ? 0.5 : st.totalCorrect / st.totalSeen
      }
      return pool.reduce((best, id) => (rate(id) > rate(best) ? id : best))
    }
    // Favour skills seen least recently, so the rotation stays wide.
    const scored = pool.map((id) => ({ id, seen: this.state(id).totalSeen }))
    scored.sort((a, b) => a.seen - b.seen)
    const head = scored.slice(0, Math.max(1, Math.ceil(scored.length / 2)))
    return head[Math.floor(Math.random() * head.length)].id
  }

  private serve(skillId: string, level: number, bucket: Bucket): ServedQuestion {
    const question = generateQuestion(skillId, level)
    const { lang, introduceTerms } = this.chooseLanguage(question)
    return { question, bucket, lang, introduceTerms, position: this.outcomes.length + 1 }
  }

  // ------------------------------------------------------------ German layer

  private chooseLanguage(q: Question): { lang: Lang; introduceTerms: string[] } {
    const slot = this.outcomes.length + 1
    if (slot % GERMAN_EVERY !== 0) return { lang: 'en', introduceTerms: [] }

    const terms = q.vocabDe ?? []
    const unknown = terms.filter((t) => VOCAB_BY_DE[t] && !this.save.vocab[t])
    const budgetLeft = MAX_NEW_TERMS_PER_DAY - this.newTermsToday()
    if (unknown.length > budgetLeft) return { lang: 'en', introduceTerms: [] }
    return { lang: 'de', introduceTerms: unknown }
  }

  private newTermsToday(): number {
    const today = isoDate()
    return Object.values(this.save.vocab).filter((v) => isoDate(v.introduced) === today).length
  }

  /** Called by the UI once the glossary card has been acknowledged. */
  introduceTerm(term: string) {
    if (this.save.vocab[term]) return
    this.save.vocab[term] = { introduced: Date.now(), seen: 0, missed: 0 }
    this.newVocab.push(term)
  }

  // ----------------------------------------------------------------- scoring

  submit(input: SubmitInput): SubmitResult {
    const served = this.current
    if (!served) throw new Error('submit() called with no active question')
    const q = served.question
    const eventual = input.firstTryCorrect || input.secondTryCorrect === true
    const now = Date.now()

    for (const term of q.vocabDe ?? []) {
      const v = this.save.vocab[term]
      if (v) v.seen++
    }

    // A German question answered wrong is a vocabulary problem until proven
    // otherwise: re-serve it in English and leave the skill untouched.
    if (served.lang === 'de' && !eventual) {
      for (const term of q.vocabDe ?? []) {
        const v = this.save.vocab[term]
        if (v) v.missed++
      }
      this.save.totals.deReserved++
      this.pendingReserve = served
      return { reservedInEnglish: true, levelUp: null, xpEarned: 0, counted: false }
    }

    const answer: Answer = {
      correct: input.firstTryCorrect,
      resolved: eventual,
      ms: input.ms,
      level: q.level,
      timestamp: now,
      lang: served.lang,
    }

    const before = this.state(q.skillId)
    const { state, change } = recordAnswer(before, answer, {
      fastTrackUsed: this.fastTrackUsed,
      levelledUpThisSession: this.levelUpSkills.has(q.skillId),
      sessionLevelUps: this.levelUpSkills.size,
    })

    let next = state
    if (!input.firstTryCorrect) {
      // Incorrect on first attempt enters the review queue, even when the
      // second attempt was right.
      next = { ...next, reviewQueue: scheduleReview(next.reviewQueue, q.qType, q.level, this.outcomes.length, now) }
    } else if (served.bucket === 'due') {
      next = { ...next, reviewQueue: advanceReview(next.reviewQueue, q.qType, now) }
    }
    this.save.skills[q.skillId] = next

    let levelUp: { skillId: string; to: number } | null = null
    if (change.kind === 'promote' || change.kind === 'fast_track') {
      this.levelUpSkills.add(q.skillId)
      levelUp = { skillId: q.skillId, to: change.to }
      this.levelUpEvents.push(levelUp)
      if (change.kind === 'fast_track') this.fastTrackUsed = true
    } else if (change.kind === 'demote') {
      // Silent. They are never told; they just gets one winnable question next.
      this.pendingRecoveryLevel = { skillId: q.skillId, level: change.to }
    }

    // XP only ever goes up. Second-attempt-correct earns full XP.
    let xpEarned = 0
    if (eventual) {
      xpEarned = 10
      if (served.bucket === 'stretch') xpEarned += 5
      if (served.lang === 'de') xpEarned += 5
    }
    this.xp += xpEarned
    this.save.xp += xpEarned

    this.outcomes.push({
      correct: input.firstTryCorrect,
      resolved: eventual,
      skillId: q.skillId,
      level: q.level,
    })

    if (eventual) {
      this.consecutiveCorrect++
      this.consecutiveMisses = 0
      if (this.recovery && this.consecutiveCorrect >= 2) this.recovery = false
    } else {
      this.consecutiveMisses++
      this.consecutiveCorrect = 0
      // Two misses in a row anywhere in a session triggers recovery mode.
      if (this.consecutiveMisses >= 2) this.recovery = true
    }

    this.appendEvent({
      t: now,
      skillId: q.skillId,
      level: q.level,
      lang: served.lang,
      firstTryCorrect: input.firstTryCorrect,
      secondTryCorrect: input.secondTryCorrect,
      hintUsed: input.hintUsed,
      ms: input.ms,
      mode: this.config.mode,
      qType: q.qType,
    })

    this.steer()
    return { reservedInEnglish: false, levelUp, xpEarned, counted: eventual }
  }

  private appendEvent(e: QuestionEvent) {
    this.save.events.push(e)
    if (this.save.events.length > 5000) {
      this.save.events = this.save.events.slice(-5000)
    }
    const t = this.save.totals
    t.questions++
    if (e.firstTryCorrect) t.firstTryCorrect++
    if (e.hintUsed) t.hints++
    t.ms += e.ms
    if (e.lang === 'de') t.deQuestions++
  }

  // ---------------------------------------------------------------- finishing

  get correctCount(): number {
    return this.outcomes.filter((o) => o.correct || o.resolved).length
  }

  /**
   * Applies the day's bookkeeping. `countsForStreak` is false for a second
   * daily challenge on the same day — allowed, but marked practice.
   */
  finish(): SessionSummary {
    const today = isoDate()
    const ms = Date.now() - this.startedAt
    this.save.totals.sessions++

    const prev = this.save.dailyLog[today]
    this.save.dailyLog[today] = {
      mode: this.config.mode,
      correct: (prev?.correct ?? 0) + this.correctCount,
      total: (prev?.total ?? 0) + this.outcomes.length,
      ms: (prev?.ms ?? 0) + ms,
    }

    // One level snapshot per skill per day, for the level-over-time chart.
    const snapshot = this.save.levelHistory[today] ?? {}
    for (const id of SKILL_IDS) snapshot[id] = this.save.skills[id].level
    this.save.levelHistory[today] = snapshot

    return {
      mode: this.config.mode,
      correct: this.correctCount,
      total: this.outcomes.length,
      xp: this.xp,
      levelUps: this.levelUpEvents,
      line: this.encouragingLine(),
      ms,
      newVocab: this.newVocab,
    }
  }

  /** Specific and true, never a score and never saccharine. */
  private encouragingLine(): string {
    if (this.levelUpEvents.length > 0) {
      const names = this.levelUpEvents.map((l) => getSkill(l.skillId).name_en)
      return `You levelled up in ${names.join(' and ')}.`
    }
    const bySkill = new Map<string, { right: number; total: number }>()
    for (const o of this.outcomes) {
      const e = bySkill.get(o.skillId) ?? { right: 0, total: 0 }
      e.total++
      if (o.correct || o.resolved) e.right++
      bySkill.set(o.skillId, e)
    }
    let best: { id: string; right: number } | null = null
    for (const [id, e] of bySkill) {
      if (e.right >= 2 && (!best || e.right > best.right)) best = { id, right: e.right }
    }
    if (best) return `You got better at ${getSkill(best.id).name_en} today.`
    if (this.newVocab.length) return `You learned a new German word today.`
    return `Good session — you kept going.`
  }

  /** Everything served so far, for the summary screen. */
  get history(): ServedQuestion[] {
    return this.served
  }
}

/** First-attempt accuracy over the most recent events, as a starting estimate. */
export function recentAccuracy(save: SaveState, n = 30): number {
  const recent = save.events.slice(-n)
  if (recent.length < 5) return 0.875 // middle of the target band
  const score = recent.reduce((s, e) => s + (e.firstTryCorrect ? 1 : e.secondTryCorrect ? 0.5 : 0), 0)
  return score / recent.length
}
