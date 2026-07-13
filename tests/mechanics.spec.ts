import { test, expect } from '@playwright/test';

// game.js exposes these as top-level `let`/function globals (global lexical
// scope), which are reachable as bare identifiers inside page.evaluate but are
// NOT properties of `window`. Declare them so TypeScript is satisfied.
declare const gameState: any;
declare const questions: any[];
declare function updatePlayerPosition(index: number, position: number): void;
declare function persistCurrentGame(state: any): Promise<void>;

test.beforeEach(async ({ page }) => {
  // Wipe storage on the FIRST load only. sessionStorage survives reloads
  // within a context, so the resume test's saved game persists across reload.
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('__wiped')) {
      localStorage.clear();
      indexedDB.deleteDatabase('BibleQuizGameDB');
      sessionStorage.setItem('__wiped', '1');
    }
  });
});

async function startTwoPlayerGame(page) {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.locator('#skip-rules').click();
  await page.locator('#start-game').click();
  await expect(page.locator('#roll-dice')).toBeEnabled();
}

test('wrong answer on a snake sends the player down', async ({ page }) => {
  await startTwoPlayerGame(page);

  const finalPos = await page.evaluate(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const g = gameState;
    const qs = questions;
    // Player 1 already on the board, one square below a snake head (47 -> 26)
    g.players[0].hasStarted = true;
    g.players[0].position = 45;
    updatePlayerPosition(0, 45);
    // Queue a known MCQ so we can deliberately answer wrong
    const mcq = qs.find((q) => q.type === 'mcq');
    g.questionPool.unshift(mcq);
    const orig = Math.random;
    Math.random = () => 0.2; // dice = 2 -> lands on 47 (snake)
    document.getElementById('roll-dice')!.click();
    await wait(2400);
    Math.random = orig;
    const wrong = [...document.querySelectorAll('#mcq-options button')]
      .find((b) => (b as HTMLElement).dataset.answer !== mcq.answer) as HTMLElement;
    wrong.click();
    await wait(200);
    document.getElementById('continue-btn')!.click();
    await wait(300);
    return g.players[0].position;
  });

  expect(finalPos).toBe(26);
});

test('landing exactly on 100 wins and shows the scoreboard', async ({ page }) => {
  await startTwoPlayerGame(page);

  const result = await page.evaluate(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const g = gameState;
    g.players[0].hasStarted = true;
    g.players[0].position = 98;
    g.players[0].score = 30;
    updatePlayerPosition(0, 98);
    const orig = Math.random;
    Math.random = () => 0.2; // dice = 2 -> 100
    document.getElementById('roll-dice')!.click();
    await wait(2400);
    Math.random = orig;
    return {
      gameOver: g.isGameOver,
      winnerVisible: !document.getElementById('winner-modal')!.hidden,
      scoreRows: document.querySelectorAll('#winner-scores .winner-score-row').length,
      winnerText: document.getElementById('winner-text')!.textContent,
    };
  });

  expect(result.gameOver).toBe(true);
  expect(result.winnerVisible).toBe(true);
  expect(result.scoreRows).toBe(2);
  expect(result.winnerText).toContain('wins the game');
});

test('the question timer marks an unanswered question as incorrect', async ({ page }) => {
  await startTwoPlayerGame(page);

  const feedback = await page.evaluate(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const g = gameState;
    g.timerSeconds = 1;
    g.players[0].hasStarted = true;
    g.players[0].position = 45;
    updatePlayerPosition(0, 45);
    const mcq = questions.find((q) => q.type === 'mcq');
    g.questionPool.unshift(mcq);
    const orig = Math.random;
    Math.random = () => 0.2; // dice = 2 -> snake question
    document.getElementById('roll-dice')!.click();
    await wait(2400);
    Math.random = orig;
    // Do not answer — let the 1s timer elapse
    await wait(1600);
    return {
      message: document.getElementById('feedback-message')!.textContent,
      continueVisible: !document.getElementById('continue-btn')!.classList.contains('hidden'),
    };
  });

  expect(feedback.message).toMatch(/Time's up/i);
  expect(feedback.continueVisible).toBe(true);
});

test('a saved game can be resumed after reload', async ({ page }) => {
  await startTwoPlayerGame(page);

  // Persist a mid-game state
  await page.evaluate(async () => {
    const g = gameState;
    g.players[0].hasStarted = true;
    g.players[0].position = 42;
    g.players[1].hasStarted = true;
    g.players[1].position = 17;
    await persistCurrentGame({
      players: g.players.map((p) => ({
        name: p.name, position: p.position, avatar: p.avatar,
        score: p.score, streak: p.streak, achievements: p.achievements, isAI: p.isAI,
      })),
      currentPlayer: 1,
      questionPool: g.questionPool.slice(0, 5).map((q) => q.id),
    });
  });

  await page.reload({ waitUntil: 'domcontentloaded' });

  // Resume prompt should appear; resuming restores the saved positions
  await expect(page.locator('#resume-modal')).toBeVisible();
  await page.locator('#resume-game-btn').click();

  const positions = await page.evaluate(() =>
    gameState.players.map((p) => p.position)
  );
  expect(positions).toEqual([42, 17]);
});

test('closing a modal returns focus to the control that opened it', async ({ page }) => {
  await startTwoPlayerGame(page);

  const returned = await page.evaluate(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const trigger = document.getElementById('history-btn')!;
    trigger.focus();
    trigger.click();
    await wait(400);
    const focusedInside = document.getElementById('history-modal')!.contains(document.activeElement);
    document.getElementById('close-history')!.click();
    await wait(200);
    return { focusedInside, returnedToTrigger: document.activeElement === trigger };
  });

  expect(returned.focusedInside).toBe(true);
  expect(returned.returnedToTrigger).toBe(true);
});

test('a hostile player name is escaped, not executed', async ({ page }) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.locator('#skip-rules').click();
  await page.locator('#player1-name').fill('<img src=x onerror="window.__xss=1">');
  await page.locator('#start-game').click();
  await expect(page.locator('#roll-dice')).toBeEnabled();

  const result = await page.evaluate(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const g = gameState;
    g.players[0].hasStarted = true;
    g.players[0].position = 98;
    updatePlayerPosition(0, 98);
    const orig = Math.random;
    Math.random = () => 0.2;
    document.getElementById('roll-dice')!.click();
    await wait(2400);
    Math.random = orig;
    return {
      xss: (window as any).__xss === 1,
      injectedImg: !!document.querySelector('#winner-scores img'),
    };
  });

  expect(result.xss).toBe(false);
  expect(result.injectedImg).toBe(false);
});
