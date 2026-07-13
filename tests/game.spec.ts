import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.clear();
    indexedDB.deleteDatabase('BibleQuizGameDB');
  });
});

test('shows rules first and continues to player setup', async ({ page }) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' });

  const setupModal = page.locator('#setup-modal');
  await expect(setupModal).toHaveClass(/modal-active/);
  await expect(page.locator('#rules-carousel')).toBeVisible();
  await expect(page.getByText('How to Play')).toBeVisible();

  for (let i = 0; i < 7; i += 1) {
    await page.locator('#carousel-next').click();
  }

  await expect(page.locator('#player-setup')).toBeVisible();
  await expect(page.locator('#start-game')).toBeVisible();
});

test('supports selecting four players during setup', async ({ page }) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.locator('#skip-rules').click();
  await page.locator('#player-count').selectOption('4');

  await expect(page.locator('#player3-input-group')).toBeVisible();
  await expect(page.locator('#player4-input-group')).toBeVisible();

  await page.locator('#player3-name').fill('Player Three');
  await page.locator('#player4-name').fill('Player Four');
  await page.locator('#start-game').click();

  await expect(page.locator('.player-card-3')).toBeVisible();
  await expect(page.locator('.player-card-4')).toBeVisible();
  await expect(page.locator('#player3')).toBeVisible();
  await expect(page.locator('#player4')).toBeVisible();
  await expect(page.locator('#roll-dice')).toBeEnabled();
});

test('loads the full markdown question bank with both formats', async ({ page }) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.locator('#skip-rules').click();
  await page.locator('#start-game').click();
  await expect(page.locator('#roll-dice')).toBeEnabled();

  const bank = await page.evaluate(() => ({
    total: (window as any).eval('questions.length'),
    types: (window as any).eval('questionBankMetadata.byType'),
  }));
  expect(bank.total).toBeGreaterThan(1500);
  expect(bank.types['true-false']).toBeGreaterThan(700);
  expect(bank.types['mcq']).toBeGreaterThan(700);
});

test('offers difficulty and timer options and tracks scores', async ({ page }) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.locator('#skip-rules').click();

  await expect(page.locator('#difficulty-select')).toBeVisible();
  await expect(page.locator('#timer-select')).toBeVisible();
  await page.locator('#difficulty-select').selectOption('hard');
  await page.locator('#start-game').click();

  // Score displays start at zero
  await expect(page.locator('#player1-score')).toHaveText('0 pts');
  await expect(page.locator('#player2-score')).toHaveText('0 pts');

  // The pool respects the difficulty selection
  const poolDifficulties = await page.evaluate(() =>
    (window as any).eval("[...new Set(gameState.questionPool.slice(0, 100).map(q => q.difficulty))]")
  );
  expect(poolDifficulties).toEqual(['hard']);

  // History modal opens and closes
  await page.locator('#history-btn').click();
  await expect(page.locator('#history-modal')).toBeVisible();
  await page.locator('#close-history').click();
  await expect(page.locator('#history-modal')).toBeHidden();
});

test('asks a question on the first roll and shows explanations', async ({ page }) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.locator('#skip-rules').click();
  await page.locator('#start-game').click();

  await page.locator('#roll-dice').click();

  await expect(page.locator('#question-modal')).toBeVisible();
  await expect(page.locator('#question-text')).not.toHaveText('');

  const trueBtn = page.locator('#true-btn');
  if (await trueBtn.isVisible()) {
    await trueBtn.click();
  } else {
    await page.locator('#mcq-options button').first().click();
  }

  await expect(page.locator('#question-feedback')).toBeVisible();
  await expect(page.locator('#feedback-explanation')).not.toHaveText('');
});
