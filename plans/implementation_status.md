# Current Project State — Bible Quiz Game

## Summary

A static, no-build Snakes & Ladders Bible-trivia game (HTML/CSS/vanilla JS +
Three.js for the 3D dice). Two audit/feature passes are complete; see
[`../AUDIT.md`](../AUDIT.md) for the full log. The game is playable,
accessible, installable (PWA), offline-capable, and regression-tested.

## Fixed in the audit passes

- Game-breaking: wrong question-bank filename (crashed on first roll) and a
  broken IndexedDB key (all saves/loads threw). Both fixed.
- Question parsing: correct MCQ answers/markers, balanced True/False variants,
  a richer offline fallback set.
- Board: snakes/ladders remapped to the artwork; token positions recalibrated;
  exact aspect ratio.
- Persistence: MCQs restored from saves; save errors caught.

## Added

- Difficulty selector, question timer, score + streak, final scoreboard.
- Difficulty-scaled AI accuracy.
- Cross-reference links in feedback.
- Resume-game prompt and game-history screen.
- Accessibility: modal focus trap + return, `:focus-visible`,
  `prefers-reduced-motion`.
- Performance: responsive board (600w/1200w × WebP/PNG via `<picture>`).
- Hardening: `escapeHtml` for user text; DOM-built links (XSS-safe).
- PWA: manifest, icons, offline service worker; favicon + social meta.
- Vendored Three.js (no CDN).
- `tests/mechanics.spec.ts` — full suite 13 passing.

## Assets

- Board source: `assets/images/bible_snakes_and_ladders_board.png` (2000×2465,
  master — kept for regeneration, not served).
- Served board variants (built by `scripts/optimize-board.js`):
  `-600.webp` (~69 KB), `-1200.webp` (~157 KB), `-600.png`, `-1200.png`.
- Regenerate with `node scripts/optimize-board.js`.

## How to run

- Play: serve the folder and open `index.html` (or open directly; the service
  worker and question fetch need `http(s)://`, not `file://`).
- Test: `npm install` then `npm test` (Playwright).
- Local static server used by tests: `node tests/static-server.cjs` (port 3002).

## Remaining work (optional — not defects)

- Vary question phrasing for engagement.
- Per-player stats / achievements screen (`achievements` field exists, unused).
- Sound-effect volume control.
- Shrink the 741 KB master board PNG if repo size matters (delivery is already
  optimized).
