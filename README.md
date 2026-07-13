# Bible Quiz Game

> Snakes & Ladders reimagined as a Bible trivia education game. Play, learn, and grow your Bible knowledge.

## Why This Exists

This game is designed to make learning the Bible engaging, fun, and accessible for everyone. By wrapping Bible trivia in the familiar and exciting format of a Snakes & Ladders board game, players can test and grow their knowledge of scriptures, biblical characters, and events in an interactive environment.

## Gameplay

- Players configure names, avatars, and player count before starting
- A player must answer an entry question and roll a 6 to enter the board
- Each roll moves the token across the board toward square 100
- Landing on **ladders** or **snakes** triggers a Bible trivia question
- Correct answers help you advance — wrong ones set you back
- The first player to land exactly on square 100 wins

## Features

- Classic Snakes & Ladders board mechanics with 1,750 Bible questions (True/False + multiple choice)
- Question difficulty selector (all / easy / medium / hard) and optional answer timer (10/20/30s)
- Score & streak tracking — +10 per correct answer, 🔥 streak bonus from 3 in a row
- Cross-reference verse links in every answer explanation (opens BibleGateway)
- Optional AI players whose accuracy scales with question difficulty
- Automatic game saving with a resume prompt, plus a game history screen
- Installable PWA — works fully offline once loaded (service worker caches the game)
- 3D animated dice (local three.js, no CDN dependency)
- Audio support with background music and sound effects
- Read-aloud support for accessibility
- Fully responsive — works on mobile and desktop
- Static, no build step — just serve the folder

## Tech Stack

- **HTML5** — semantic, accessible markup
- **CSS3** — responsive layout, animations, and theming (including a grid skeleton loader)
- **Vanilla JavaScript (ES6+)** — zero frameworks, pure game logic
- **Playwright** — automated testing

## How to Run

Serve the folder with any static file server so the question bank can load, e.g.:

```bash
node tests/static-server.cjs
# then open http://127.0.0.1:3002
```

Opening `index.html` directly from the filesystem also works, but browsers block
the `fetch()` of the markdown question bank on `file://`, so the game falls back
to a small built-in question set.

For local testing with Playwright:

```bash
npm install
npx playwright install chromium
npm test
```

## Project Structure

```
index.html              # Main game screen and modals
css/styles.css          # Layout, themes, dice, board, and responsive UI
js/game.js              # Game state, rules, dice, questions, audio, and storage
Christian_Bible_Knowledge_Question_Bank_Converted.md  # Question bank loaded at runtime (875 questions x 2 formats)
assets/images/          # Board, tokens, avatars, and dice images
assets/audio/           # Music and sound effects
tests/                  # Playwright TypeScript tests + static test server
```

---

*Built with purpose. Designed for learning. Made to grow in faith.*
