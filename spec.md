# MathQuest — Adaptive Mental Math App

A Duolingo-style math practice app for a single learner (early primary, strong
mental arithmetic, bilingual EN/DE). Built as a local-first single-page web app.

The core architectural rule: **there is no question bank. Every question is
produced by a generator function with difficulty parameters.** This gives
infinite fresh content and lets the adaptive engine dial difficulty
continuously.

---

## 1. Learner profile (design target)

Already solid:
- Multi-digit +, −, ×, ÷ mentally
- Mean, median, mode
- Percentage basics, fraction basics
- Rounding, exponent basics
- Complete-the-series questions (a genuine strength — use as confidence fuel)

Needs scaffolding:
- Word problems
- Applied / logical / deductive reasoning

Language:
- English is primary. All questions default to English.
- German appears as an interleaved vocabulary layer, not as a difficulty spike.

---

## 2. Tech stack

- React 18 + Vite
- TypeScript (strict)
- Tailwind CSS
- Zustand (or plain React context) for state
- `localStorage` for persistence — no backend, no login, no network calls
- Vitest for generator unit tests

Single-page. Must work offline. Must work on tablet and desktop; touch-first
sizing (large tap targets, numeric keypad on-screen).

---

## 3. Session modes

Three entry points on the home screen. All three feed the same adaptive engine.

### 3.1 Daily Challenge (streak-bearing)

- Child chooses **3 questions** or **5 questions** before starting.
- Completing it (regardless of score) increments the streak. **Streak is for
  showing up, not for being perfect.** Breaking a streak over a wrong answer is
  demoralising and teaches risk-aversion.
- One Daily Challenge per calendar day counts toward the streak. Extra runs are
  allowed but marked "practice" and don't double-count.
- Question selection is deliberately biased for success:
  - ~60% from skills at or just below current level (confidence)
  - ~30% from the spaced-repetition due queue (retention)
  - ~10% one stretch question at level+1 (growth)
- Never put a weak-area word problem as question 1. Open with a series or
  arithmetic question.
- Streak display: current streak, longest streak, and a small calendar heatmap
  of the last 30 days.
- Streak freeze: 1 earned per 7-day streak, auto-consumed on a missed day, max 2
  banked. Prevents one sick day wiping six weeks of momentum.

### 3.2 Quick Session (12 questions)

- Mixed, interleaved across all unlocked skills. Interleaving beats blocking for
  retention — never serve 12 percentage questions in a row here.
- Target duration 5–7 minutes.
- Composition per session:

  | Source | Count |
  |---|---|
  | Spaced-repetition due items | 3 |
  | Current-level skills (rotating) | 6 |
  | Strength skills (series / arithmetic) | 2 |
  | Stretch (level + 1) | 1 |

- No two consecutive questions from the same skill.
- Ends with a summary screen: XP earned, per-skill movement, one "you got better
  at ___ today" line.

### 3.3 Topic Practice

- Child picks a skill from the skill map (e.g. **Percentages**).
- Session length: 8 questions, or endless mode until they stop.
- **Starts at their current stored level for that skill, not level 1.** Never
  make them re-grind material they have mastered.
- Within a topic session, difficulty still auto-adjusts using the same rules —
  it just doesn't leave the topic.
- Show the level ladder for that skill at the top so progress is visible
  (e.g. "Percentages — Level 4 of 10").

---

## 4. Adaptive engine (the important part)

### 4.1 Per-skill state

```ts
interface SkillState {
  skillId: string;
  level: number;          // 1..10
  levelProgress: number;  // 0..100, XP-like within the level
  window: Answer[];       // rolling last 8 answers for this skill
  dueAt: number | null;   // spaced-repetition timestamp
  srsStage: number;       // 0..5, drives review interval
  totalSeen: number;
  totalCorrect: number;
}

interface Answer {
  correct: boolean;
  ms: number;            // response time
  level: number;         // level the question was served at
  timestamp: number;
  lang: 'en' | 'de';
}
```

### 4.2 Promotion / demotion rules

Evaluate after every answer, for that skill only.

**Promote (level + 1)** when either:
- 3 consecutive correct at the current level, **or**
- last 5 answers ≥ 80% correct AND median response time < the skill's
  `fastThresholdMs` for that level.

**Fast-track (level + 2)** when:
- 3 consecutive correct AND all three answered in < 50% of `fastThresholdMs`.
- Capped at one fast-track per session, to avoid launching them into level 9 off
  a lucky run.

**Demote (level − 1)** when:
- 2 consecutive incorrect at the current level, **or**
- last 5 answers < 40% correct.
- On demotion, immediately serve one question at the new lower level as a
  recovery win. Never end a session on a demotion.
- Floor is level 1. A skill never demotes below its `highWaterMark - 2`, so a
  bad day can't erase a month.
- **Demotion is silent.** Level-*ups* are announced and celebrated; level-downs
  are never shown, never animated, never mentioned. The skill ring simply
  doesn't advance. They should experience the app getting easier for a moment, not
  a message telling them they got worse.

**Hold** otherwise.

### 4.3 The accuracy target

The standard adaptive-practice target is ~80% accuracy. **For this learner, aim
for 85–90%.** They are discouraged by wrong answers, so the engine should err
toward too easy rather than too hard. A child who is ahead of their year group can
afford a slower difficulty ramp; they cannot afford losing interest.

Steering:
- Rolling accuracy above 92% → increase the proportion of stretch questions.
- Rolling accuracy below 78% → drop the stretch bucket entirely for the rest of
  the session and bias toward strength skills until it recovers.
- Never let a session fall below 70% accuracy. If it does, the engine has failed
  and should quietly serve mastered-level questions to the end.

### 4.4 Response-time thresholds

Mental math speed matters more than it does for written work. Each skill defines
`fastThresholdMs` per level (roughly: level 1 = 8s, scaling to level 10 = 25s
for multi-step problems). Time is used **only for promotion, never for
demotion** — slow-and-correct must never be punished.

No visible countdown timer. Timing is silent. Visible timers create anxiety and
push guessing.

### 4.5 Spaced repetition

Any question answered incorrectly enters the review queue for its skill.

| SRS stage | Next review |
|---|---|
| 0 | same session, 3 questions later |
| 1 | +1 day |
| 2 | +3 days |
| 3 | +7 days |
| 4 | +16 days |
| 5 | retired |

Correct on review → stage + 1. Incorrect → back to stage 0.

### 4.6 Failure handling — hard design constraints

**This learner is strongly discouraged by wrong answers.** Every rule below
overrides any conflicting instruction elsewhere in this spec.

**Two attempts before anything is "wrong".**
A first incorrect answer never shows a failure state. It shows a hint and
re-opens the input:

> "Close — try thinking about it this way: 25% is the same as one quarter."

Only the second attempt records an outcome. Even then the skill engine may treat
a second-attempt-correct as a partial success (counts as correct for XP and the
session, counts as incorrect for spaced repetition only).

**A free hint button, always available, before answering.**
Labelled "Give me a clue", not "I need help". Costs nothing. Using it is
recorded quietly for the parent view but carries no visible penalty. Reaching
for a clue must always feel cheaper than getting it wrong.

**No failure vocabulary anywhere in the UI.**
Banned: "Wrong", "Incorrect", "Oops", "Failed", red X marks, buzzer sounds,
shaking animations. Use instead: "Not yet — let's look at this one", "Almost",
"Let's work it through". Neutral colour for a miss (amber/grey), never red.

**Cool-down after two misses.**
If they miss two questions in a row anywhere in a session, the engine enters
*recovery mode*: it serves questions from their strongest skills at mastered level
until they have two correct in a row, then resumes. Recovery mode is invisible to
them — it just feels like the questions got friendly again.

**Stretch questions are placed early, never late.**
The one level+1 question in a session goes at position 2 or 3. A session must
always end on a question at a mastered level, so the last thing they experience
is a win. Never place a word problem or deduction question last.

**Sessions never show a fraction or a percentage score.**
The summary shows what they got right and what they learned, not "8/12" or "67%".
Something like: "9 right today. You levelled up in Percentages." A score out of
12 invites them to focus on the 3 they missed.

**Missed questions come back as wins, not as re-tests.**
When a spaced-repetition item resurfaces, serve it one level *below* where they
missed it first, then step back up. The point of review is to rebuild
confidence in that skill, not to confirm the failure.

**Weak skills open in no-fail mode.**
`word_problems` and `deduction` levels 1–3 use two-option multiple choice with a
worked explanation shown either way. No free-text entry until level 4. These
skills are also gated: they only appear in Quick Sessions once at least three
other skills have reached level 4, so they never dominate their early experience.

**Promotion pacing.**
Promotion is capped at **one level-up per skill per session**, and at most three
level-ups across all skills per session. A level-up should feel like an event.
It also prevents the engine climbing so fast that they hit a wall in the same
sitting where they were succeeding.

---

## 5. Skill tree

Each skill has levels 1–10. Levels are *parameter presets* fed to the generator,
not separate question sets.

| Skill ID | Name | Notes |
|---|---|---|
| `arith_add_sub` | Addition & Subtraction | Strength |
| `arith_mul` | Multiplication | Strength |
| `arith_div` | Division & Remainders | Strength |
| `number_sense` | Rounding & Place Value | |
| `estimation` | Estimation | Bridges to word problems |
| `fractions` | Fractions | |
| `percentages` | Percentages | |
| `exponents` | Exponents & Powers | |
| `statistics` | Mean, Median, Mode, Range | |
| `series` | Series & Patterns | **Strength — confidence anchor** |
| `word_problems` | Word Problems | **Weak — own scaffolded ladder** |
| `deduction` | Logic & Deduction | **Weak — own scaffolded ladder** |

### 5.1 Example level ladders

**`arith_mul`**

| Level | Parameters |
|---|---|
| 1 | 1-digit × 1-digit |
| 2 | 2-digit × 1-digit, no carry |
| 3 | 2-digit × 1-digit, with carry |
| 4 | 2-digit × 2-digit, round numbers (×20, ×30) |
| 5 | 2-digit × 2-digit |
| 6 | 3-digit × 1-digit |
| 7 | 3-digit × 2-digit |
| 8 | Missing factor: 24 × ? = 288 |
| 9 | Chained: 12 × 5 × 3 |
| 10 | Mixed with order of operations |

**`percentages`**

| Level | Parameters |
|---|---|
| 1 | 50% and 100% of round numbers |
| 2 | 10% and 25% of round numbers |
| 3 | 10/20/50% of 2–3 digit numbers |
| 4 | 5%, 15%, 75% |
| 5 | Any multiple of 5% |
| 6 | Arbitrary % of round numbers |
| 7 | Reverse: 12 is what % of 48? |
| 8 | Reverse: 20% of ? = 15 |
| 9 | Percentage increase / decrease |
| 10 | Two-step: 10% off then 20% off |

**`series`** (their strength — let it run genuinely hard)

| Level | Parameters |
|---|---|
| 1 | +n constant step |
| 2 | −n constant step |
| 3 | ×n geometric |
| 4 | Alternating two operations |
| 5 | Step that itself increases (+1, +2, +3…) |
| 6 | Squares, cubes, powers |
| 7 | Fibonacci-like (sum of previous two) |
| 8 | Missing term in the middle, not the end |
| 9 | Two interleaved series |
| 10 | Describe the rule, not just the next term |

Ladders for the remaining skills follow the same shape — implementer should
write them in `src/skills/<skillId>.ts` alongside the generator.

---

## 6. Question generator interface

```ts
interface Question {
  id: string;
  skillId: string;
  level: number;
  prompt_en: string;
  prompt_de: string;          // always provided, even if served in EN
  answer: string | number;
  answerType: 'numeric' | 'choice' | 'text';
  choices?: string[];         // for multiple choice
  hint?: string;              // shown after first wrong attempt
  explanation: string;        // shown after the answer is revealed
  vocabDe?: string[];         // German terms this question introduces
  fastThresholdMs: number;
}

type Generator = (level: number, rng: RNG) => Question;
```

Rules for implementers:

- Generators are **pure functions** of `(level, seed)`. Fully unit-testable.
- Every generator must guarantee the answer is computable mentally at that level
  — no 4-digit long division at level 3.
- Distractors for multiple choice must be *plausible errors* (off-by-one,
  place-value slip, wrong operation), never random numbers.
- Every question ships with an `explanation` written in child-friendly language
  showing the method, not just the answer.
- Numbers should vary in shape, not just magnitude — mix round and awkward.

### 6.1 Sample generators

```ts
// percentages, level 7 — reverse percentage
const whole = pick(rng, [40, 48, 50, 60, 80, 120]);
const part  = whole * pick(rng, [0.25, 0.5, 0.75]);
prompt_en: `${part} is what percent of ${whole}?`
prompt_de: `${part} sind wie viel Prozent von ${whole}?`
vocabDe: ['Prozent']

// deduction, level 4 — constrained number puzzle
prompt_en: `I am thinking of a number. It is between 40 and 60.
            It can be divided by 7. It is odd. What is my number?`
answer: 49
explanation: `Multiples of 7 between 40 and 60 are 42 and 49. 49 is the odd one.`

// deduction, level 6 — missing operators
prompt_en: `Fill in the signs:  12 ? 4 ? 3 = 9`
answer: '÷, ×'   // 12 ÷ 4 × 3
answerType: 'choice'

// series, level 9 — two interleaved series
prompt_en: `What comes next?  2, 10, 4, 20, 6, 30, 8, ?`
answer: 40
explanation: `There are two patterns taking turns: 2,4,6,8 and 10,20,30,40.`
```

---

## 7. German vocabulary layer

Goal: they pick up the German *words* used in maths, without German ever making
the maths harder.

Rules:

1. Every 5th question in a session is served in German — but **only using
   vocabulary already introduced**.
2. The first time a German term appears, show a small glossary card before the
   question: the word, the English equivalent, and a one-line example. They taps
   "Got it" to continue.
3. **A German question answered incorrectly does not count as a skill error.**
   Instead, re-serve the same question in English. If they get it right in
   English, the issue was vocabulary, not maths — log it to the vocab review
   queue, leave the skill level untouched.
4. Introduce at most 2 new German terms per day.
5. A "Wörterbuch" screen lists every term learned so far, tappable, with the
   count of times seen.

### 7.1 Vocabulary list (introduce in this order)

| German | English |
|---|---|
| die Summe | sum |
| die Differenz | difference |
| das Produkt | product |
| der Quotient | quotient |
| der Rest | remainder |
| zusammen | together / in total |
| die Hälfte | half |
| das Doppelte | double |
| mehr als / weniger als | more than / less than |
| gerade / ungerade | even / odd |
| der Bruch | fraction |
| der Zähler | numerator |
| der Nenner | denominator |
| das Prozent | percent |
| runden / gerundet | to round / rounded |
| der Mittelwert | mean / average |
| der Median | median |
| der Modalwert | mode |
| die Spannweite | range |
| die Potenz | power (exponent) |
| hoch | to the power of |
| das Quadrat | square |
| die Reihe / die Folge | series / sequence |
| die Zahl | number |
| die Ziffer | digit |
| teilen durch | divide by |
| mal | times |
| plus / minus | plus / minus |
| gleich | equals |
| wie viel(e) | how much / how many |

---

## 8. Scaffolding the weak areas

Word problems and deduction get a **different treatment**, not just harder
numbers. These two skills promote more slowly (require 4 consecutive correct,
not 3) and demote faster into support mode.

### 8.1 Word problems ladder

| Level | Format |
|---|---|
| 1 | One step, one operation, numbers they can already do in their head |
| 2 | One step, irrelevant extra number present (practice filtering) |
| 3 | Two steps, **step 1 shown as a highlighted sub-question** |
| 4 | Two steps, sub-question shown only after 10 seconds of no input |
| 5 | Two steps, no scaffold |
| 6 | Match-the-question: given a story and an answer, pick the question |
| 7 | What's missing: a problem with a number removed — "what would you need to know?" |
| 8 | Two steps with fractions or percentages |
| 9 | Three steps |
| 10 | Multi-step with a distractor and an estimation check |

**Scaffold mechanics** (levels 3–4): rather than showing the answer, break the
problem visibly:

> Ben has 24 stickers. They gives 1/4 to Mia, then buys 9 more. How many now?
> - **Step 1:** How many stickers did they give away? `[ ]`
> - **Step 2:** How many does they have now? `[ ]`

The scaffold fades: level 3 always shows both boxes, level 4 shows them only on
request or after a pause, level 5 shows none.

### 8.2 Deduction ladder

| Level | Format |
|---|---|
| 1 | "Which of these is bigger?" with reasoning |
| 2 | I'm thinking of a number — 2 clues, small range |
| 3 | I'm thinking of a number — 3 clues |
| 4 | Odd-one-out, with a "why?" choice |
| 5 | Missing operator: `12 ? 4 = 3` |
| 6 | Missing operators, two slots |
| 7 | Balance puzzles: `▲ + ▲ = 10, ▲ + ■ = 12, ■ = ?` |
| 8 | True/false statements about a set of numbers |
| 9 | Simple logic grid (2×2): who has which number |
| 10 | Multi-constraint number puzzles |

Every deduction question shows a **worked explanation** on completion,
regardless of whether they got it right. This is where the learning happens.

---

## 9. Screens

1. **Home** — streak counter + heatmap, three big buttons: Daily Challenge,
   Quick Session, Topic Practice. Total XP and current "rank".
2. **Daily Challenge setup** — choose 3 or 5 questions. Two large cards.
3. **Skill map** — the 12 skills as nodes with level rings, tappable to start a
   topic session. Locked skills greyed with unlock condition shown.
4. **Question screen** — prompt, on-screen numeric keypad, answer field. No
   timer. "Give me a clue" button always visible. Language badge (EN/DE).
5. **Feedback** — correct: brief animation, XP tick, next. First miss: hint plus
   re-open the input, no failure state. Second miss: the worked explanation in
   neutral colours, then move on. Never red, never a buzzer.
6. **Session summary** — count of correct answers (never a fraction or
   percentage), XP, skills that levelled up, one specific encouraging line,
   streak status.
7. **Wörterbuch** — German vocabulary learned.
8. **Parent view** (small link, no password needed) — per-skill level and
   accuracy, 30-day activity, list of most-missed question types, average
   session length. Read-only.

Tone throughout: encouraging but not saccharine. Never "Oops!" or babyish
language — they are young but mathematically ahead; talk to them accordingly.

---

## 10. Gamification

- **XP**: 10 per correct, +5 stretch bonus, +5 for a German question answered
  correctly in German.
- **Streak**: daily, with freezes as described above.
- **No hearts / no lives.** Failure should not end a session. Misses produce
  explanations and a gentler repeat later, not punishment.
- **XP only ever goes up.** Nothing in the app subtracts XP — not hints, not
  misses, not slow answers. A number that can go down is a number that can
  punish.
- Second-attempt-correct earns full XP. Getting there after a hint is still
  getting there.
- **Level rings** on each skill node — visual mastery.
- **Milestones**: "First time at Level 5", "10 German words learned",
  "7-day streak", "50 series questions". Unlocked as collectible cards.

---

## 11. Persistence and durability

### 11.1 Storage

Primary store: `localStorage` under a single key, `mathquest.v1`. Written after
every answer, not just at session end — an app closed mid-session must lose
nothing.

```ts
interface SaveState {
  version: 1;
  skills: Record<string, SkillState>;
  streak: { current: number; longest: number; lastCompleted: string; freezes: number };
  dailyLog: Record<string, { mode: string; correct: number; total: number; ms: number }>;
  vocab: Record<string, { introduced: number; seen: number; missed: number }>;
  xp: number;
  milestones: string[];
  events: QuestionEvent[];   // rolling log, see below
}
```

### 11.2 Event log (this is what the stats are built from)

Every question answered appends one record. Without this you can show current
state but not trends, which is most of what a parent actually wants to see.

```ts
interface QuestionEvent {
  t: number;              // timestamp
  skillId: string;
  level: number;
  lang: 'en' | 'de';
  firstTryCorrect: boolean;
  secondTryCorrect: boolean | null;
  hintUsed: boolean;
  ms: number;             // time to first answer
  mode: 'daily' | 'quick' | 'topic';
  qType: string;          // generator variant, e.g. 'reverse_percent'
}
```

Cap the log at the most recent 5,000 events (roughly a year of daily use) and
drop the oldest beyond that. Keep aggregate counters separately so trimming the
log never loses lifetime totals.

### 11.3 Surviving iPadOS

Safari aggressively clears script-writable storage for sites not used in seven
days. **Home-screen web apps are treated differently from tabs**, which is the
main practical reason to install this to the Home Screen rather than bookmark
it. Still, treat local storage as something that can vanish:

1. On first launch, call `navigator.storage.persist()` to request durable
   storage. Show nothing to the user either way.
2. **Auto-backup**: once a day, write a full JSON snapshot and offer it through
   the Web Share API / a download link on the parent screen. On iPadOS this
   saves into Files or iCloud Drive in two taps.
3. **Export / Import buttons** in the parent view, always available. Export
   produces `mathquest-backup-YYYY-MM-DD.json`. Import merges by taking the
   higher `highWaterMark` and the union of event logs, so restoring an old
   backup never rolls them backwards.
4. On startup, if the save is missing but a previous install was detected
   (a flag in a separate storage mechanism, e.g. IndexedDB), show the parent a
   one-line prompt to restore from a backup file.

### 11.4 On remote checking

With no backend, the stats live on the iPad. If you want to check their progress
from your own phone rather than picking up their device, you have three options,
in increasing order of effort:

- **Simplest**: they tap Export weekly and AirDrops the JSON to you. A small
  viewer page in the same app (`/viewer`) renders any imported file, so you can
  open their backup on your own device and see the full dashboard.
- **Middle**: add a free Supabase or Firebase project and sync the event log on
  each session end. Roughly 50 lines of code, but now there's an account and a
  network dependency.
- **Avoid**: a GitHub personal access token embedded in the app to write to a
  private Gist. It works, but it puts a live credential on a child's iPad.

Recommendation: build the local version and the `/viewer` page first. Only add
real sync if picking up the iPad genuinely turns out to be a nuisance.

---

## 12. Parent dashboard and statistics

Reached from a small link in the corner of the home screen. No password — a
child who finds it will be bored by it, and a lock just means you'll be the
one locked out when you've forgotten the code.

### 12.1 Headline cards

- Current streak, longest streak, sessions this week
- Total questions answered, total time practising
- Skills at each level (a small distribution bar)

### 12.2 Charts

- **Level over time**, one line per skill, weekly resolution. The clearest
  single picture of progress.
- **First-attempt accuracy**, 7-day rolling. This is the honest number — the
  two-attempt rule means their visible experience is much rosier than this line.
  Watch it: if it climbs above 95% the app has gone too easy.
- **Hint rate** by skill. A skill with high accuracy *and* high hint usage is
  not actually mastered.
- **Median response time** by skill, trending down as fluency builds.
- **Activity heatmap**, last 90 days.

### 12.3 Tables

- **Most-missed question types**, ranked, with an example of each. This is the
  most actionable thing on the page — it tells you what to sit down and work
  through with them.
- **Skills that have stalled**: no level change in 14 days despite being
  practised.
- **German vocabulary**: words introduced, times seen, times a German question
  had to be re-served in English.
- **Session history**: date, mode, questions, first-try accuracy, duration.

### 12.4 Weekly summary

A short generated paragraph at the top, plain language:

> This week: 5 sessions, 61 questions, 4-day streak. Percentages went from
> level 3 to level 5. Word problems have not moved in two weeks and they used a
> hint on 6 of 9 of them — worth doing a few together. Learned 3 new German
> words.

Generate this from the event log with simple rules. No cleverness needed, and
it's the only part of the dashboard you'll reliably read.

---

## 13. Deployment and installing on the iPad

Hosted free on **GitHub Pages**, installed to the Home Screen as a PWA. No app
store, no developer account, no expiry.

### 13.1 Repo setup

- `vite.config.ts` must set `base: '/<repo-name>/'` or the built asset paths
  break on Pages. This is the single most common failure here.
- Build to `dist/`, deploy via a GitHub Action on push to `main`
  (`actions/deploy-pages`). Enable Pages → Source: GitHub Actions in repo
  settings.
- Result is a URL like `https://<user>.github.io/mathquest/`.

### 13.2 PWA requirements

Use `vite-plugin-pwa`. It must produce:

- `manifest.webmanifest` with `display: "standalone"`, `orientation: "any"`,
  a `start_url` matching the base path, and a theme colour.
- Icons at 192×192 and 512×512, plus an `apple-touch-icon` at 180×180 — iOS
  ignores the manifest icons and will otherwise show a screenshot of the page.
- `<meta name="apple-mobile-web-app-capable" content="yes">` and
  `apple-mobile-web-app-status-bar-style`.
- A service worker precaching the whole app shell. The app is entirely
  self-contained (no API calls, no fonts from a CDN), so **it should work fully
  offline after the first load** — on a plane, in the car, on hotel wifi.

### 13.3 Install steps on the iPad

1. Open the Pages URL in **Safari** (not Chrome — Add to Home Screen behaves
   differently).
2. Share → Add to Home Screen → name it.
3. Launch from the Home Screen icon. It opens fullscreen with no browser chrome
   and, critically, gets the more durable storage treatment.

Add these three lines to the repo README, because you will forget them.

### 13.4 Updating

The service worker should check for a new version on launch and update silently
in the background, applying on next launch. Do not show them an update prompt.
Push to `main`, and the next morning they have the new version.

---

## 14. Build order

1. Generator framework + `Question` type + seeded RNG + Vitest harness
2. Three strength skills (`arith_mul`, `arith_div`, `series`) with all 10 levels
3. Question screen + keypad + two-attempt feedback + persistence + event log
4. **Deploy to GitHub Pages as an installable PWA and put it on the iPad.**
   Do this early, while there is almost nothing to break. Shipping the pipeline
   on day one turns every later change into a one-line push.
5. Adaptive engine (promotion/demotion/SRS) with unit tests over simulated runs
6. Quick Session (12 questions)
7. Daily Challenge (3/5) + streak
8. Skill map + Topic Practice
9. Remaining strength skills (fractions, percentages, statistics, exponents,
   rounding, estimation)
10. Parent dashboard + export/import + `/viewer` page
11. German layer + glossary cards + Wörterbuch
12. Word problems ladder with fading scaffolds
13. Deduction ladder
14. Milestones, weekly summary generation, auto-backup

### Testing note

Before shipping the adaptive engine, write a **simulation test**: a synthetic
learner with a fixed true ability per skill, answering 500 questions. Assert:

- the engine converges to a level near that ability
- rolling accuracy settles in the 85–90% band
- **no simulated session ever contains three consecutive misses**
- **every simulated session ends on a correct answer at a mastered level**
- no session drops below 70% accuracy

The last three are the discouragement guardrails. They are the assertions most
likely to fail on a subtle engine bug, and the ones that matter most here.
