# MathQuest

Adaptive mental-math practice for one child. Local-first, offline, no backend,
no login, no network calls. Built from `spec.md`.

There is **no question bank**. Every question is produced by a generator
function with difficulty parameters, so the content is infinite and the adaptive
engine can dial difficulty continuously.

---

## Installing it on an iPhone or iPad

**https://astki-kr.github.io/mathquest/**

1. Open that link in **Safari** — not Chrome. Add to Home Screen behaves
   differently in other browsers, and on iOS only Safari's version reliably
   produces a real standalone install.
2. Share → **Add to Home Screen** → name it.
3. Launch it from the Home Screen icon, not from a Safari tab or bookmark —
   that's what gets the fullscreen, no-browser-chrome treatment, and the more
   durable storage treatment iOS gives home-screen web apps rather than tabs.

After the first load it works fully offline — on a plane, in the car, on hotel
wifi. Install it this same way on both devices; the save data is per-device
(see Backups below for moving progress between them).

### Making it feel like an installed app, not a website

Three things matter here, easy to get wrong:

- **The icon must have no transparency.** iOS applies its own rounded-corner
  mask and shadow on top of whatever icon you give it — if that icon has
  transparent pixels (e.g. a rounded square baked in with the corners cut out
  as alpha), iOS renders those transparent pixels as solid **black**, not
  see-through. The icon ends up with ugly black corners instead of blending
  into the Home Screen, and it's a half-redundant mask on top of iOS's own.
  `apple-touch-icon.png` here is a true RGB image (no alpha channel at all) —
  full-bleed, square, opaque — specifically to avoid this.
- **A launch screen for every common device size.** Without
  `apple-touch-startup-image` links, opening from the Home Screen shows a
  blank flash of whatever background colour the browser defaults to before
  any content paints. With them, that moment is a branded screen instead —
  this is the single biggest part of "feels like an app opening" rather than
  "a web page loading." Eight sizes are covered, from iPhone SE up through
  iPad Pro 12.9", each with the exact `media` query Apple's WebKit expects
  (`device-width` / `device-height` / `-webkit-device-pixel-ratio` /
  `orientation`) — get any of those wrong and that size silently shows no
  splash at all rather than erroring.
- **`display: "standalone"` plus a matching `scope`/`start_url`** in the
  manifest, so the installed icon opens with no address bar and stays inside
  the app rather than ever handing off to a Safari tab.

---

## Running it locally

```sh
npm install
npm run dev        # http://localhost:5173
npm test           # generators, engine, simulation, and UI
npm run build      # production build into dist/
npm run simulate   # tuning harness: accuracy, level convergence
npm run sweep      # guardrail breach rates across 15,000 simulated sessions
```

Node 20 or newer.

---

## Deploying

Hosted free on GitHub Pages, installed to the Home Screen as a PWA. No app
store, no developer account, no expiry.

1. Push this folder to a GitHub repo.
2. Repo Settings → Pages → **Source: GitHub Actions**.
3. Push to `main`. `.github/workflows/deploy.yml` builds and deploys.

The workflow sets `BASE_PATH` from the repo name automatically. If you build
locally for Pages, set it yourself:

```sh
BASE_PATH=/mathquest/ npm run build
```

Getting `base` wrong is the single most common failure here — the app loads a
blank page because every asset path 404s.

The service worker updates silently in the background and applies on next
launch. There is deliberately no update prompt.

---

## How it works

### The adaptive engine

Per skill, the engine keeps a level (1–10), a rolling window of recent answers,
and a spaced-repetition queue. After every answer it evaluates promotion and
demotion for that skill only.

- **Promote** on three consecutive correct at the current level, or on the last
  five being ≥80% with a median response time under the level's threshold.
- **Fast-track** two levels on three consecutive correct all answered in under
  half the threshold. Once per session.
- **Demote** on two consecutive misses at the current level. Never below
  `highWaterMark − 2`, so a bad day cannot erase a month. **Demotion is silent** —
  level-ups are celebrated, level-downs are never shown.

Only questions served **at or above** the current level count toward those
streaks. Questions served below it are confidence work: they are expected to get
them right, so they carry no information about whether the level should move.
Counting them would ratchet the level upward with nothing able to bring it back.

### The 85–90% accuracy target

The spec sets a target of 85–90% first-attempt accuracy — higher than the usual
80% adaptive target, because this learner is discouraged by wrong answers.

Those two things are in tension: a three-up/two-down ladder settles a learner
near 57% accuracy *at the frontier*, and no arrangement of the serving mix
changes what the ladder converges to. What it does change is how many questions
sit at that frontier.

So the confidence bucket is closed-loop. A minority of confidence questions are
served exactly at the current level — those are the frontier probes the
promotion and demotion rules read. The rest are served one to three levels
below, and how far below is steered by their measured accuracy: under target it
drops further, over target it moves back up. The level still tracks their ability;
the controller only decides which rung gets served.

`npm run simulate` reports where this lands and `npm run sweep` measures the
guardrail breach rates across 15,000 sessions and 25 independent seeds:

| | |
|---|---|
| First-attempt accuracy on **taught** questions | **0.86** — inside the band |
| First-attempt accuracy on **everything they see** | **0.90** |
| Level vs true ability | mean signed error **−0.6** (erring easy, as specified) |
| Sessions not ending on a win | **0 of 15,000** |
| Sessions under the 70% floor | **0 of 15,000** |
| Sessions with three misses in a row | **2 of 15,000** (0.013%) |

The two accuracy numbers differ because the discouragement guardrails add
questions that are deliberately easy — recovery questions after two misses,
mastered-level session closers, and the extra closers that guarantee a session
ends on a win. Those are about 37% of what they answer. The controller regulates
the taught questions into the spec's 85–90% band; the guardrails then lift their
*experienced* accuracy a few points above it. That is the intended direction of
error — the spec says to err toward too easy rather than too hard.

### The discouragement guardrails

These override everything else, and the simulation test asserts them:

- **Two misses in a row are always answered with level 1 of whichever skill they
  gets right most often**, until they have two correct in a row. Not "a bit easier"
  — the bottom of the ladder, because a stored level can sit above their true
  ability but their hit rate cannot. This part is absolute: it is the engine's own
  decision, and the test asserts zero breaches.

  Whether they then *gets* that question right is not the engine's to decide, so
  "no session ever contains three consecutive misses" cannot be guaranteed
  outright — only made vanishingly unlikely. Measured across 15,000 simulated
  sessions: **2 sessions, 0.013%**. The test bounds a regression at 15× that.
- Every session ends on a correct answer at a mastered level. If the planned
  questions run out on a miss, the session quietly extends with easier ones.
- No full-length session drops below 70% accuracy. (A three-question daily
  cannot be rescued to 70% without doubling its length, so for those the
  guarantee is only that it ends on a win.)
- A first incorrect answer is never a failure state — it shows a clue and
  re-opens the input. Only the second attempt records an outcome, and a
  second-attempt-correct still earns full XP.
- No failure vocabulary anywhere in the UI. No red, no buzzers, no shaking. A
  test drives a whole deliberately-missed session and asserts the rendered DOM
  never contains any of it.
- XP only ever goes up. Nothing subtracts it — not hints, not misses, not slow
  answers.

### Timing

Response time is recorded silently and used **only** for promotion, never for
demotion — slow-and-correct is never punished. There is no visible timer;
visible timers create anxiety and push guessing.

### Addition & Subtraction now starts at 3-digit, up to 99,999

Both ends of this ladder were too easy for this learner: the floor opened at
"within 20" and the ceiling capped around 4 digits. The whole ladder is
rebuilt — level 1 now starts at 3-digit addition (no carry), ramping through
3-digit with a forced carry (level 2) and a forced borrow (level 3), then
4-digit (4–7) to a genuine 5-digit ceiling (8–10, up to 99,999 by level 10).

Two correctness things worth recording, since they only showed up once numbers
grew past 2 digits:

- The explanation used to say "Tens: ... Ones: ..." — accurate for a 2-digit
  number, but mislabelled for anything bigger (what it actually shows is
  "everything but the last digit" plus "the last digit," which sums correctly
  at any size — the wording just hadn't caught up). Relabelled to match what
  is actually being shown.
- The subtraction hint always said "count up from b to a," sound advice for a
  gap of a few, bad advice once the gap is in the thousands. It now switches
  to column-subtraction-with-borrowing once either number reaches 1,000.

### Daily Challenge opens on series, guaranteed

Series & Patterns is this learner's clearest confidence anchor, and the spec
already says a Daily Challenge should open on "a series or arithmetic
question" rather than a weak-area one — but the original opener just picked
*some* non-weak skill by rotation, with no guarantee series itself was the one
chosen. It now always is: the first question of every Daily Challenge (3 or 5,
not the KenKen one) is series, specifically. Everything downstream — XP,
accuracy tracking, the stretch-bonus rule — treats it exactly like an ordinary
confidence question; the only difference is which skill got picked.

### The German layer

Every fifth question is served in German, using only vocabulary already
introduced. At most two new terms a day, each shown as a glossary card first. A
German question answered incorrectly **does not count as a skill error** — it is
re-served in English, and if they get it right there, the issue was vocabulary,
not maths.

### Puzzle Mode, KenKen and CrossMath

A fourth entry point alongside Daily Challenge, Quick Session and Topic
Practice. Tapping it opens a choice of three, not one fixed mix:

- **Series & Logic** — `series` and `deduction`, interleaved. Deduction is
  normally gated out of auto-composed sessions until three other skills reach
  level 4 (spec §8); this mode is opened deliberately, the same way a topic
  is chosen, so it is exempt here too.
- **KenKen** — a size-picker (4×4 / 5×5 / 6×6), then an endless session of
  nothing but KenKen at that size. No series, no deduction mixed in, and no
  adaptive level driving the difficulty — the point is choosing exactly what
  to solve.
- **CrossMath** — a difficulty-picker (Easy 5×5 / Medium 7×7 / Hard 9×9), then
  an endless session of nothing but CrossMath at that difficulty, the same
  "just let me pick" shape as KenKen's size-picker.

These used to be one interleaved three-skill mix. Splitting them was a direct
request: a learner who wants KenKen does not also want two unrelated skills
showing up uninvited, and "pick a size and go" is a different, simpler
interaction than the adaptive ladder's "serve me something near my level."
CrossMath followed the same pattern when it was added later, rather than
being folded into the Series & Logic interleave.

**How the size-picker bypasses levels without a second engine.** A chosen
size maps to the hardest level at that grid size (`LEVEL_FOR_SIZE`, e.g. 6×6
→ level 10) and is served via `pinnedLevel` — every question sits at exactly
that level throughout, no "at or just below current level" steering, no
stretch variation mixed in. This reuses Topic Practice's existing machinery
rather than needing a parallel one, and the adaptive engine's own
frontier-probe rule (§4.2 above) already makes it safe without any special
-casing: a pinned level *below* the stored one is confidence work and cannot
move the stored level either way; one *at or above* it is a genuine probe and
can promote normally — succeeding at a harder size chosen on purpose is real
progress, not something to suppress.

**KenKen** is the grid-based arithmetic logic puzzle: fill an *n*×*n* grid so
every row and column contains each number from 1 to *n* exactly once (a mini
Sudoku), and the numbers in each boxed "cage" combine — using the shown
operation — to the cage's target. The ladder's floor is **4×4** — a 3×3 proved
too easy for this learner, so levels 1–6 now ramp through cage size and every
operation at that one grid size before it grows to 5×5 at level 7 and 6×6 at
level 10, rather than spending three levels on a size that was never the
challenge.

**The daily KenKen.** A third option on the Daily Challenge screen, alongside
3 and 5 questions: one KenKen puzzle a day. It gets progressively tougher
*because* nothing special had to be built for that — KenKen's level already
persists across every session exactly like every other skill, and its rolling
"last 8 answers" window already spans across days rather than resetting each
time, so three correct days running promotes it the normal way. A missed daily
puzzle still gets the same guarantee as everywhere else: it does not just end
there, easier follow-up puzzles are served until it ends on a win.

- **Generation is exact, not searched for.** A valid solved grid is built
  directly from a cyclic Latin square (valid by construction; permuting its
  rows, columns and symbols preserves that), so there is no backtracking on
  the way to "a grid that works." Cages are grown by randomized, edge-connected
  walks, sized by level (1–2 cells at level 1, up to 4 at level 10).
- **Uniqueness is checked, with a bounded worst case.** A backtracking solver
  counts solutions up to 2 and stops the instant it stops mattering (only
  "exactly one" vs. "more than one" is ever needed). If a layout isn't uniquely
  solvable, the generator retries — up to 15 times, same seeded `rng`, so the
  result stays reproducible — and accepts the last attempt if none resolve.
  Worst measured single-generation time at the hardest level (6×6): 127ms
  across 500 samples. No stall is visible when a question is served.
- **Subtraction and division cages stay exactly two cells**, the standard
  KenKen convention — neither operation has an unambiguous value for three or
  more numbers. Three-or-more-cell cages only ever use `+` or `×`.
- **Grid solving is genuinely slow work**, nothing like a one-line sum, so its
  `fastThresholdMs` (used only for promotion, never demotion) scales with grid
  size rather than using the shared level-based curve.
- **Classified `kind: 'core'`, not `'strength'`, and marked `slow: true`.**
  Both matter: `'strength'` is what recovery mode and the Quick/Daily
  opener-closer bias reach for as a *fast* confidence win after a miss, and a
  multi-minute grid puzzle is the opposite of that — so it must never be
  recovery's answer to two misses in a row. `slow` excludes it from Quick
  Session and Daily Challenge outright, since both run to a tight time budget
  (5–7 minutes) a 6×6 grid would blow through uninvited. It stays available in
  Topic Practice and Puzzle Mode, where spending real time on it is the point.

A wrong full-grid attempt does not clear the grid — the two-attempt rule shows
a clue and lets the child fix what's wrong rather than restart from blank, and
the worked explanation after a second miss renders the actual solved grid, not
just text.

### CrossMath

A crossword of arithmetic equations: every row and every column of number
cells reads as one equation, **strictly left to right** — deliberately no
operator precedence, the standard convention for this puzzle genre and the
one that keeps a 3-to-5-term chain unambiguous for a child to check by hand.
A size-(2·*m*−1) grid holds *m* numbers and *m*−1 operator symbols per line,
the last symbol always `=`; the cells between (odd row, odd column) are
unused, crossword-style filler. Levels 1–3 run 3-term lines (5×5), 4–6 run
4-term (7×7), 7–10 run 5-term (9×9) — grid size and term count grow together,
which is what actually makes the chain harder, not just bigger. Easy / Medium
/ Hard in the free-play picker map to the hardest level at each size (3 / 6 /
10), the same convention KenKen's size-picker uses.

- **Construction is direct, not searched for.** The (*m*−1)×(*m*−1) sub-grid of
  cells that are a genuine input position for both their row and column is
  filled with free random values; every other cell is a *result* of some
  line's equation and is computed straight from those inputs, never guessed.
  The one cell that is a result of two different lines at once (the bottom
  -right corner) is resolved by searching a bounded set of operator choices
  for both lines until they land on the same value — the only real search in
  the whole generator.
- **Uniqueness is checked by algebraic deduction, not brute-force guessing.**
  Given the clues a solver actually has, any row or column with exactly one
  unknown cell left is solved directly — forward if that cell is the line's
  own result, backward through the chain (inverting each later operation in
  turn) otherwise. This repeats until no further deduction is possible; only
  the (normally small) remainder, if any, falls back to a tightly bounded
  backtracking search, deliberately capped low enough to fail fast rather than
  search exhaustively — which also biases every generated puzzle toward ones
  solvable by quick, direct deduction, not obscure case analysis.
- **Blanks are chosen one at a time**, the same technique real puzzle
  generators use for removing clues from a finished Sudoku: tentatively blank
  a cell, keep it only if the puzzle is still uniquely solvable, otherwise put
  it back and try a different cell — rather than picking a large blank set up
  front and hoping it is still unique.
- **Classified `kind: 'core'` and `slow: true`**, identical reasoning to
  KenKen: never recovery mode's fast confidence win, excluded from Quick
  Session and Daily Challenge's tight time budget, available in Topic
  Practice and Puzzle Mode.
- Worst measured single-generation time across all 10 levels: well under
  100ms average; a wrong full-grid attempt keeps what was typed (same rule as
  KenKen), and the worked explanation after a second miss renders the actual
  solved grid.

### The real reason it kept "opening a cached version"

Every earlier fix for this (the force-update button, the IndexedDB migration
fix) addressed a real problem, but not the one actually causing repeated
reports of a stuck-old build. The root cause was simpler and more structural:
`vite-plugin-pwa`'s injected registration script calls
`serviceWorker.register()` exactly once, on the page's `load` event, and
nothing in the app ever asked the browser to check again after that. The
browser's own background heuristics are the only fallback (roughly once every
24h, on navigation) — and reopening a Home Screen PWA on iOS is frequently a
*resume* of a suspended page rather than a fresh navigation, so even that
rarely fired. The app could sit on a stale build indefinitely with no actual
re-check ever happening, for as long as it was never force-quit.

`lib/swUpdate.ts` fixes the actual mechanism: every time the app is opened or
resumed (`visibilitychange` back to `"visible"`), it actively asks the browser
to check the network for a newer service worker, and reloads once if a new
one takes control. The reload lands at the exact moment the app is being
opened — which reads as normal loading — rather than from a periodic
background poll that could land mid-answer.

**There is also now a definite way to check**, instead of guessing from how
the app looks or behaves: Parent view shows a build identifier (short commit
SHA + build time, embedded at build time in `vite.config.ts` from
`GITHUB_SHA`). Compare it against the commit just pushed to know for certain
whether a given device is current.

### The restore banner that kept showing up with nothing to restore

Reported directly: across desktop Chrome, desktop Safari, the installed
phone app and a saved bookmark, "Restore from a backup?" kept appearing with
no real backup behind it. The previous fix (not reloading on a brand-new
service worker's first activation) closed one path to this, but not the
actual design flaw.

`markInstalled()` — the flag `hadPreviousInstall()` checks — was written
unconditionally on every single app mount, regardless of whether any real
progress existed yet. Across a long debugging session, every browser and
device gets loaded more than once — a cache gets cleared, a fresh install is
tried, a different browser is tested — and each of those plants the flag on
its very first load. The next time any of those same environments loads with
an empty save (which is constant while testing), the app concludes "this
looks like data was lost" and offers to restore something that was never
actually there in the first place.

Fixed by moving where the flag gets written: `commit()` in `useStore.ts` only
records it once `save.totals.questions > 0` — genuine recorded progress, not
merely "this origin loaded." The flag can now only ever be true when there is
something real behind it. Also made "Dismiss" (and "Restore") clear the flag
rather than just hiding the banner for that page load — a device that
already picked up the old, over-eager flag would otherwise show the same
offer again on its very next empty-save load even after this fix shipped.

7 new tests, including simulating the exact bug directly: four repeated
"fresh install, never played anything" mounts, asserting the banner never
appears across any of them — and a second test confirming the genuine case
(real progress, then the save goes missing) still correctly offers to
restore, since the fix narrows the trigger rather than removing it.

### A genuine bug in the previous fix — and the fix for the fix

The auto-update mechanism above shipped with a real bug of its own, found by
actually measuring instead of reasoning about CSS from a screenshot (see
below): `controllerchange` fires both when a genuinely newer service worker
replaces an older one, AND the very first time a service worker ever
activates on a brand-new visit — there is no prior controller to compare
against on that first activation, so it isn't an update at all. Reloading on
both cases meant every brand-new visit triggered a pointless automatic reload
moments after loading. That reload then raced the "has this device been used
before?" check on a still-empty save and spuriously showed the
restore-from-backup banner — not a cosmetic glitch, an extra element
rendered above *every* screen, including mid-question, eating real vertical
space. Fixed by only reloading when `navigator.serviceWorker.controller` was
already set before `setupAutoUpdate()` ran — a real prior controller being
replaced, not a first-ever one appearing.

### Verifying a layout fix by actually measuring it

Several rounds of "the question screen needs scrolling on a phone" were
fixed by CSS reasoning alone and still didn't hold up, because jsdom (what
the rest of the test suite runs on) does not run a real layout engine — it
cannot see excess whitespace or overflow, only DOM structure. The eventual
fix came from installing `playwright-chromium` and measuring the actual
rendered `document.documentElement.scrollHeight` against `window.innerHeight`
at real device viewport sizes (iPhone SE 375×667 up to 14 Pro Max 430×932),
rather than estimating it. That measurement is what surfaced the
service-worker bug above in the first place — the extra height came from an
element reasoning about the CSS alone would never have revealed.

### A render error no longer takes the whole app down

Reported as "sometimes the link is broken" / "not showing properly." An audit
found the real structural gap: nothing anywhere caught a render error. Any
uncaught throw — the undefined-skill crash found and fixed earlier, a
corrupted localStorage value, a future bug not yet found — unmounted the
entire React tree, leaving a blank white page with no message and no way back.
That is indistinguishable from "the site is down," regardless of how small or
rare the underlying bug actually is.

A top-level `ErrorBoundary` now wraps the app. It does not fix the bug that
triggered it, but it stops that bug from taking out the whole page: a calm
recovery screen ("nothing has been lost — progress is saved after every
answer"), a button back to the home screen, and a button that forces a clean
reload (`lib/update.ts`'s `forceUpdate`) for the case where the crash was
caused by a stale cached build rather than live data.

### The home screen heatmap, twice

The 30-day activity heatmap on the home screen rendered as a single stray
square with the rest of the grid collapsed to nothing — reported as "a big box
with only a small green box inside." The first fix (adding `w-full` so the
grid had a definite width to divide its implicit `fr`-sized columns against)
was correct as far as it went, but the underlying pattern —
`grid-auto-flow: column` generating implicit auto-sized tracks — is a rougher
-supported corner of CSS Grid than it looks, and it was still not the
engineering bar this deserved.

Two changes, not one more patch to the same approach:

- `Heatmap` now uses the plainest possible Grid pattern: an explicit
  `grid-template-columns: repeat(n, minmax(0, 1fr))`, filled in normal
  row-major order. This is the same mechanism Tailwind's own `grid-cols-n`
  utilities use — about as battle-tested as CSS Grid gets.
- The heatmap is gone from the home screen entirely, not just fixed. It added
  real vertical weight to the first screen for a chart that duplicates
  something already in Parent view, where detailed history actually belongs.
  The home screen's streak card is now one compact row — current streak,
  longest, freezes if any — with no grid of any kind, so there is nothing left
  there to collapse. Parent view keeps the full 90-day heatmap, now on the
  more robust pattern.

---

## Layout

```
src/
  skills/        one file per skill: 10-rung ladder + pure generator
  engine/        adaptive rules, spaced repetition, session composition
  store/         localStorage persistence, migration, merge, streak
  screens/       home, daily setup, skill map, question, summary, vocab, parent, viewer
  components/    keypad, choices, scaffold, rings, charts
  i18n/          the German vocabulary list
  lib/           seeded RNG, stats, backup, milestones
```

Generators are **pure functions of `(level, rng)`**, so every question in a test
is reproducible from a seed. The question-*instance* seed is seedable too
(`seedQuestionIds`), which matters more than it looks: the variant a generator
picks decides the question's `qType`, `qType` drives the spaced-repetition
queue, and the queue decides what gets served next. Left on the clock, a failing
simulation could not be replayed. `src/skills/generators.test.ts` runs every
generator at every level across 60 seeds and checks the answer is computable,
multiple-choice contains the answer exactly once, and nothing renders as
`undefined` or `NaN`.

---

## Backups

Storage is `localStorage` under a single key, written after every answer. Safari
can clear script-writable storage for sites unused for seven days, which is the
main practical reason to install to the Home Screen rather than bookmark it.

The save is kept in **three places**, because any one of them can be taken away:

| | |
|---|---|
| `localStorage` | the fast synchronous copy the next launch reads |
| A rolling backup slot | rescues a corrupt primary; rewritten at session boundaries |
| **IndexedDB mirror** | written after every answer, and what survives when Safari clears localStorage |

On startup the app reads localStorage, then consults the mirror. If
localStorage was cleared, the mirror is adopted wholesale. If both exist they
are merged, and because the merge takes the higher of every counter, startup can
only ever move progress forwards.

**A write that would lose lifetime progress is refused.** This is the important
one. `load()` reports *why* it returned an empty save — a genuine first run, a
recovered backup, or a failed read — and a failed read can no longer be mistaken
for a first run. Previously it could: a single transient storage error returned
an empty save, and the next answer wrote it straight over the real history, so a
momentary glitch became permanent loss. Now the empty save never reaches
storage.

Treat local storage as something that can vanish anyway:

- The app asks for durable storage on first launch, silently.
- **Export** in the parent view produces `mathquest-backup-YYYY-MM-DD.json`. On
  iPadOS the share sheet saves it into Files or iCloud Drive in two taps.
- **Import** merges by taking the higher `highWaterMark` and the union of event
  logs, so restoring an old backup never rolls them backwards.
- If the save is missing but a previous install is detected, the parent gets a
  one-line prompt to restore.
- The parent view shows storage health: whether the app is installed to the
  Home Screen, whether the browser marked storage durable, and whether the
  second copy exists.

Exporting is still the only thing that survives a wiped device, so it stays the
recommendation — the layers above buy time, they do not replace a file you hold.

### Checking their progress from your own phone

Open `#/viewer` in the same app on any device and pick one of their exported
backup files. It renders the full dashboard read-only, without saving anything
and without you picking up their iPad.

Real sync (Supabase/Firebase) is deliberately not built. Add it only if the
export routine turns out to be a nuisance in practice.

## KenKen

A separate KenKen puzzle app lives in `public/kenken/` and is served at
https://astki-kr.github.io/mathquest/kenken/ — daily challenge plus practice grids (3×3 to 9×9).
Open it in Safari on iPhone/iPad → Share → Add to Home Screen.
