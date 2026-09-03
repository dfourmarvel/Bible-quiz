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

- Classic Snakes & Ladders board mechanics
- Skeleton shimmer board loader grid with support for responsive layouts
- Optional AI players for solo play
- Audio support with background music and sound effects
- Read-aloud support for accessibility
- Fully responsive — works on mobile and desktop
- Static, no-build — open index.html and play instantly

## Tech Stack

- **HTML5** — semantic, accessible markup
- **CSS3** — responsive layout, animations, and theming (including a grid skeleton loader)
- **Vanilla JavaScript (ES6+)** — zero frameworks, pure game logic
- **Playwright** — automated testing

## How to Run

Open `index.html` directly in any modern browser — no build step required.

For local testing with Playwright:

```bash
npm install
npm test
```

## Project Structure

```
index.html              # Main game screen and modals
css/styles.css          # Layout, themes, dice, board, and responsive UI
js/game.js              # Game state, rules, dice, questions, audio, and storage
Christian_Bible_Knowledge_Question_Bank_Converted.md  # Question bank loaded at runtime
assets/images/          # Tokens, avatars, and dice images
assets/audio/           # Music and sound effects
tests/                  # Playwright TypeScript tests
```

---

*Built with purpose. Designed for learning. Made to grow in faith.*
