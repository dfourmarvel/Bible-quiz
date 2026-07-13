# Project Audit — Bible Quiz Game

A record of the two audit/feature passes performed on the Bible Quiz, what was
found, what was fixed, and what was added. Written after the fact from the
committed work, so every item below is **done** unless marked otherwise.

## How to use this document

Each phase groups related work. Severity reflects impact at the time of
discovery:

### Severity legend

| Icon | Meaning |
|---|---|
| 🔴 | Game-breaking — unplayable until fixed |
| 🟠 | Major — wrong behaviour or data |
| 🟡 | Minor — UX / correctness rough edge |
| 🟢 | Polish / infrastructure / nice-to-have |

### Issue summary

| Phase | Focus | Status |
|---|---|---|
| 0 | Restore playability | ✅ Done |
| 1 | Question-parsing pipeline | ✅ Done |
| 2 | Board data & calibration | ✅ Done |
| 3 | Persistence | ✅ Done |
| 4 | Gameplay features | ✅ Done |
| 5 | Accessibility | ✅ Done |
| 6 | Performance & assets | ✅ Done |
| 7 | Cleanup & hardening | ✅ Done |
| 8 | Discoverability | ✅ Done |
| 9 | Tests | ✅ Done |

---

## Phase 0 — Restore playability (round 1)

### 0.1 🔴 Game crashed on the first roll (wrong question-bank filename)
`QUESTION_SOURCE_PATH` pointed at `bible_questions.md`, which does not exist.
The fetch failed, the game fell back to a **single** hard-coded question, and
the question pool emptied immediately — `getNextQuestion()` then read `.type`
off `undefined` and every turn threw. Repointed to
`Christian_Bible_Knowledge_Question_Bank_Converted.md` (1,750 parsed questions)
and hardened the empty-pool path.

### 0.2 🔴 IndexedDB persistence threw on every save/load
`isCurrent` was stored as a boolean, which is **not a valid IndexedDB key**, so
`IDBKeyRange.only(true)` raised `DataError` on load and the whole persistence
layer was dead. Switched to `1`/`0`.

---

## Phase 1 — Question-parsing pipeline (round 1)

### 1.1 🟠 MCQ answer/marker parsing produced wrong answers
The MCQ parser read the block's first answer line (the True/False answer, not
the MCQ's) and left the ✅/❌ correctness markers in the option text, giving the
answer away. Fixed to slice from the MCQ heading and strip markers.

### 1.2 🟠 Every True/False statement was "True"
The source bank renders each T/F item directly from the correct answer, so all
were true — a coin-flip beat the game. Now false variants are generated from MCQ
distractors so True and False appear ~50/50.

### 1.3 🟡 Fallback question set was a single item
Replaced with a small, self-contained set of eight real Bible T/F questions with
explanations for when the bank can't be fetched (e.g. `file://`).

---

## Phase 2 — Board data & calibration (round 1)

### 2.1 🟠 Snakes & ladders didn't match the board artwork
The `snakes`/`ladders` maps were inherited from the template and did not match
the painted board. Re-derived both maps from the board image (every snake
head/tail and ladder top/bottom is marked with a "?").

### 2.2 🟠 Token positions were miscalibrated
Recalculated the cell-centre percentages from the measured grid pixels
(image 2000×2465, grid interior x 123–1783, y 449–2108) and set the board
container aspect ratio to the exact 123.25%.

---

## Phase 3 — Persistence (round 1)

### 3.1 🟡 Saved MCQs were dropped on restore
The pool-restore filter kept only `true-false` questions. Widened to include
`mcq`, with a rebuild fallback. Save errors are now caught.

---

## Phase 4 — Gameplay features (round 1)

All new, opt-in, and off by default where appropriate:

- 🟢 **Difficulty selector** (All / Easy / Medium / Hard) filtering the pool.
- 🟢 **Question timer** (Off / 10 / 20 / 30s); a timeout counts as a wrong answer.
- 🟢 **Score + streak** — +10 per correct, +5 bonus from 3 in a row (🔥 badge),
  live on the player cards and a final scoreboard in the winner modal.
- 🟢 **Difficulty-scaled AI accuracy** (easy 80% / medium 60% / hard 45%);
  AI now consumes a real question and scores like a human.
- 🟢 **Cross-reference links** in feedback, opening the passage on BibleGateway.
- 🟢 **Resume-game prompt** instead of a silent restore.
- 🟢 **Game history screen** (navbar) backed by the archive store.

---

## Phase 5 — Accessibility (round 2)

- 🟡 **Modal focus trap + focus return.** Open modals now keep keyboard focus
  inside, focus the first control on open, and restore focus to the triggering
  element on close.
- 🟢 Global `:focus-visible` ring for keyboard users.
- 🟢 `prefers-reduced-motion` support.

## Phase 6 — Performance & assets (round 2)

- 🟠 **Broken build script.** `scripts/optimize-board.js` referenced
  `menstrual-maze-board.png` (a leftover from the template) and would crash.
  Repointed at the real board.
- 🟢 **Responsive board.** The board is now emitted at 600w and 1200w in both
  WebP and PNG and served via a correct `<picture>` (width `srcset` + `sizes`
  on both the `<source>` and the `<img>`). A phone loads ~69 KB instead of the
  741 KB source (~157 KB on desktop).

## Phase 7 — Cleanup & hardening (round 2)

- 🟢 Removed a **202-line duplicated block** in `styles.css` (older copies of
  the nav / board / token / dice rules that the later definitions superseded).
- 🟢 Removed dead JS: the `setDiceRolling` no-op, unused constants
  (`CELL_SIZE`, `DICE_ROLL_FRAMES`, `DICE_FRAME_DELAY`, `IMAGE_PATH`), and the
  unused `difficultyLevels` object.
- 🟠 **XSS hardening.** Player names in the winner and history views are escaped
  (`escapeHtml`); cross-reference links are built from DOM nodes rather than
  string concatenation. Verified empirically: a hostile name renders as inert
  text and never executes.

## Phase 8 — Discoverability (round 2)

- 🟢 **PWA** — `manifest.json` + icons and a `service-worker.js` that caches the
  app shell, question bank, board variants, audio and avatars for offline play.
- 🟢 Favicon, apple-touch-icon, and Open Graph / Twitter meta.
- 🟢 Vendored `three.js` locally (`js/vendor/three.min.js`) — no CDN dependency.

## Phase 9 — Tests

- 🟠 Kept the base specs green (`audit`, `dice`, `game`).
- 🟢 Added `tests/mechanics.spec.ts`: snake slide-down, win + scoreboard, timer
  expiry, save/resume roundtrip, modal focus return, and XSS escaping.
- **Full suite: 13 passing.**

---

## Appendix A — What's working well (don't break these)

- 3D dice (Three.js, vendored) with an animated tumble and exact face landing.
- Board mechanics: roll-a-6 to start, bounce-back from 100, snake/ladder
  question gating.
- 1–4 players, avatars, AI toggle, entry-question boost.
- Rules carousel, theme toggle, music/sound toggles, read-aloud (TTS).
- IndexedDB persistence with a localStorage fallback and game archiving.

## Appendix B — Content note

Spot-checks across the 875-question bank (e.g. Elisha's axe head → 2 Kings 6,
Ruth meeting Boaz → Ruth 2) came back correct and well-sourced, so no
mass content correction was undertaken. The one soft observation is stylistic:
nearly every question is a "which chapter/verse…" lookup — by design of the
source bank, not a defect.

## Appendix C — Backlog (optional, not defects)

- Vary question phrasing for more engagement.
- Per-player stats / achievements screen (the `achievements` field exists).
- Sound-effect volume control.
