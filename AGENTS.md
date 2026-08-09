# Bible-quiz

Educational board game (Bible knowledge/trivia), vanilla HTML/CSS/JS. Static site — no build step, no framework.

## Structure
- `index.html`, `css/`, `js/` — the game itself
- `assets/` — images, including `bible_snakes_and_ladders_board.png`
- `Christian_Bible_Knowledge_Question_Bank_Converted.md` — source question bank
- `scripts/` — helper scripts (e.g. image processing via `sharp`)
- `tests/` — Playwright end-to-end tests

## Commands
- `npm test` — runs Playwright tests (`playwright.config.ts`)
- No dev server script defined — open `index.html` directly in a browser, or use the `run` skill to launch it

## Notes
- GitHub: dfourmarvel/Bible-quiz
- When changing quiz questions/content, check `Christian_Bible_Knowledge_Question_Bank_Converted.md` for the source of truth before editing in-page content.
