import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.clear();
    indexedDB.deleteDatabase('BibleQuizGameDB');
  });
});

async function answerQuestionIfShown(page) {
  // A turn can chain questions (e.g. entering on a 6 lands on the ladder at
  // square 1), so keep answering until no more appear.
  for (let i = 0; i < 3; i += 1) {
    const questionModal = page.locator('#question-modal');
    const shown = await questionModal
      .waitFor({ state: 'visible', timeout: 2500 })
      .then(() => true)
      .catch(() => false);
    if (!shown) return;

    // Answer whichever format is displayed (true/false or multiple choice)
    const trueBtn = page.locator('#true-btn');
    if (await trueBtn.isVisible()) {
      await trueBtn.click();
    } else {
      await page.locator('#mcq-options button').first().click();
    }
    await page.locator('#continue-btn').waitFor({ state: 'visible', timeout: 2000 });
    await page.locator('#continue-btn').click();
    await page.waitForTimeout(1600); // allow any follow-up dice/move animation
  }
}

test('roll dice button triggers a 3D dice roll after game start', async ({ page }) => {
  const consoleErrors: string[] = [];
  page.on('console', msg => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });

  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.locator('#skip-rules').click();
  await page.locator('#start-game').click();

  const rollButton = page.locator('#roll-dice');
  await expect(rollButton).toBeEnabled();

  // The 3D dice renders into a WebGL canvas
  await expect(page.locator('#dice-canvas-container canvas')).toBeVisible();

  await rollButton.click();
  await answerQuestionIfShown(page);

  const rolledNumber = page.locator('.rolled-number');
  await expect(rolledNumber).toHaveText(/[1-6]/, { timeout: 4000 });
  await expect(rollButton).toBeEnabled({ timeout: 5000 });

  await rollButton.click();
  await answerQuestionIfShown(page);
  await expect(rolledNumber).toHaveText(/[1-6]/, { timeout: 4000 });
  await expect(rollButton).toBeEnabled({ timeout: 5000 });
  expect(consoleErrors).toEqual([]);
});
