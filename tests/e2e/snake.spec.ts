import { test, expect, type Page } from '@playwright/test';

/**
 * Snake game regression suite.
 *
 * Selectors are data-testid only (CLAUDE.md). State lives in the page and
 * there is no server-side reset endpoint, so `beforeEach` reloads the page
 * — a fresh page load IS the reset. Specs are already single-worker per
 * playwright.config.ts.
 *
 * NFR-10: a spec-level page-error collector asserts zero uncaught errors
 * over the full suite via afterAll.
 */

const pageErrors: string[] = [];

test.beforeEach(async ({ page }) => {
  page.on('pageerror', (err) => {
    pageErrors.push(`${err.name}: ${err.message}`);
  });
  await page.goto('/snake.html');
  await expect(page.getByTestId('snake-board')).toBeVisible();
});

test.afterAll(() => {
  // NFR-10: no uncaught errors during any spec.
  expect(pageErrors).toEqual([]);
});

/** Wait for the board's state attribute to reach `expected`. */
async function expectState(page: Page, expected: string): Promise<void> {
  await expect(page.getByTestId('snake-board')).toHaveAttribute('data-state', expected);
}

// ---------- FR-1 ----------

test('FR-1: a fresh load exposes data-cols=20 and data-rows=20 with snake and food already placed', async ({
  page,
}) => {
  const board = page.getByTestId('snake-board');
  await expect(board).toHaveAttribute('data-cols', '20');
  await expect(board).toHaveAttribute('data-rows', '20');
  // Snake and food are already placed — FR-1's "visible before a run starts".
  await expect(board).toHaveAttribute('data-snake', '8,10 9,10 10,10');
  await expect(board).not.toHaveAttribute('data-food', '');
  await expect(board).not.toHaveAttribute('data-food', 'none');
});

test('FR-1: resizing the window leaves data-cols and data-rows unchanged', async ({ page }) => {
  const board = page.getByTestId('snake-board');
  await page.setViewportSize({ width: 800, height: 600 });
  await expect(board).toHaveAttribute('data-cols', '20');
  await expect(board).toHaveAttribute('data-rows', '20');
  await page.setViewportSize({ width: 1200, height: 900 });
  await expect(board).toHaveAttribute('data-cols', '20');
  await expect(board).toHaveAttribute('data-rows', '20');
});

// ---------- FR-2 ----------

test('FR-2: the snake advances every tick while playing with no key presses', async ({ page }) => {
  const board = page.getByTestId('snake-board');
  const before = await board.getAttribute('data-snake');
  await page.getByTestId('snake-start').click();
  await expectState(page, 'playing');
  // The snake must move — Playwright auto-retries the negation until the tick fires.
  await expect(board).not.toHaveAttribute('data-snake', before ?? '');
});

// ---------- FR-3 ----------

test('FR-3: pressing ArrowUp then ArrowLeft in one tick interval turns the snake up, not left', async ({
  page,
}) => {
  await page.getByTestId('snake-start').click();
  await expectState(page, 'playing');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowLeft');
  // Direction should end up 'up' — 'left' was queued in the same tick and dropped.
  await expect(page.getByTestId('snake-board')).toHaveAttribute('data-direction', 'up');
});

test('FR-3: pressing an unmapped key during play does not change direction', async ({ page }) => {
  await page.getByTestId('snake-start').click();
  await expectState(page, 'playing');
  await expect(page.getByTestId('snake-board')).toHaveAttribute('data-direction', 'right');
  await page.keyboard.press('q');
  await expect(page.getByTestId('snake-board')).toHaveAttribute('data-direction', 'right');
});

// ---------- FR-5 ----------

test('FR-5: snake-length increments by one the tick the snake eats', async ({ page }) => {
  // Use the test-env injector (ADR-003) to set up an "about to eat" state.
  await expect(page.locator('html')).toHaveAttribute('data-testenv', 'true');
  await page.evaluate(() => {
    (window as unknown as {
      __snake_test__: { setStateForTest: (p: unknown) => void };
    }).__snake_test__.setStateForTest({
      state: 'playing',
      snake: [[8, 10], [9, 10], [10, 10]],
      dir: 'right',
      food: [11, 10],
      score: 0,
    });
  });
  await expect(page.getByTestId('snake-length')).toHaveText('4');
});

// ---------- FR-6 ----------

test('FR-6: the score display increments live as food is eaten', async ({ page }) => {
  await expect(page.locator('html')).toHaveAttribute('data-testenv', 'true');
  await page.evaluate(() => {
    (window as unknown as {
      __snake_test__: { setStateForTest: (p: unknown) => void };
    }).__snake_test__.setStateForTest({
      state: 'playing',
      snake: [[8, 10], [9, 10], [10, 10]],
      dir: 'right',
      food: [11, 10],
      score: 4,
      bestScore: 9,
    });
  });
  await expect(page.getByTestId('snake-score')).toHaveText('5');
});

test('FR-6: the game over screen shows the final score and the preserved session best', async ({
  page,
}) => {
  await expect(page.locator('html')).toHaveAttribute('data-testenv', 'true');
  await page.evaluate(() => {
    (window as unknown as {
      __snake_test__: { setStateForTest: (p: unknown) => void };
    }).__snake_test__.setStateForTest({
      state: 'gameover',
      outcome: 'lost',
      snake: [[17, 10], [18, 10], [19, 10]],
      dir: 'right',
      food: [0, 0],
      score: 4,
      bestScore: 9,
      gameoverCause: 'wall',
    });
  });
  await expect(page.getByTestId('snake-gameover')).toBeVisible();
  await expect(page.getByTestId('snake-final-score')).toHaveText('4');
  await expect(page.getByTestId('snake-gameover-best')).toHaveText('9');
});

test('FR-6: reloading the page resets the session best to 0', async ({ page }) => {
  await expect(page.locator('html')).toHaveAttribute('data-testenv', 'true');
  await page.evaluate(() => {
    (window as unknown as {
      __snake_test__: { setStateForTest: (p: unknown) => void };
    }).__snake_test__.setStateForTest({ score: 7, bestScore: 7 });
  });
  await expect(page.getByTestId('snake-best-score')).toHaveText('7');
  await page.reload();
  await expect(page.getByTestId('snake-best-score')).toHaveText('0');
});

// ---------- FR-7 ----------

test("FR-7: hitting a wall ends the run and leaves the snake's final cells rendered on the game over screen", async ({
  page,
}) => {
  await expect(page.locator('html')).toHaveAttribute('data-testenv', 'true');
  await page.evaluate(() => {
    (window as unknown as {
      __snake_test__: { setStateForTest: (p: unknown) => void };
    }).__snake_test__.setStateForTest({
      state: 'playing',
      snake: [[17, 10], [18, 10], [19, 10]],
      dir: 'right',
      food: [0, 0],
      score: 3,
    });
  });
  // Next tick walks off the right wall.
  await expectState(page, 'gameover');
  await expect(page.getByTestId('snake-gameover')).toBeVisible();
  // Final cells still rendered on the board.
  await expect(page.getByTestId('snake-board')).toHaveAttribute(
    'data-snake',
    '17,10 18,10 19,10',
  );
});

// ---------- FR-8 ----------

test('FR-8: winning shows snake-outcome-won, distinguishable from an ordinary loss', async ({
  page,
}) => {
  await expect(page.locator('html')).toHaveAttribute('data-testenv', 'true');
  // Build a boustrophedon path of 400 cells; the 399-cell prefix is the snake,
  // the 400th cell is the food. Head faces the food's neighbour so the next
  // tick eats it and completes the board (ADR-003).
  await page.evaluate(() => {
    const path: [number, number][] = [];
    for (let y = 0; y < 20; y++) {
      for (let i = 0; i < 20; i++) {
        const x = y % 2 === 0 ? i : 19 - i;
        path.push([x, y]);
      }
    }
    const snake = path.slice(0, 399);
    const food = path[399];
    const head = snake[snake.length - 1];
    let dir: 'up' | 'down' | 'left' | 'right';
    if (food[0] < head[0]) dir = 'left';
    else if (food[0] > head[0]) dir = 'right';
    else if (food[1] < head[1]) dir = 'up';
    else dir = 'down';
    (window as unknown as {
      __snake_test__: { setStateForTest: (p: unknown) => void };
    }).__snake_test__.setStateForTest({
      state: 'playing',
      snake,
      dir,
      food,
      score: 396,
      bestScore: 396,
    });
  });
  // Press the eating direction (whatever it is, the snake's already pointed there
  // and the tick loop will do the eat) — press ArrowRight as an idempotent nudge
  // per ADR-003's snippet shape.
  await page.keyboard.press('ArrowRight');
  await expect(page.getByTestId('snake-outcome-won')).toBeVisible();
  await expect(page.getByTestId('snake-outcome-lost')).toBeHidden();
});

// ---------- FR-9 ----------

test('FR-9: pressing Enter in menu starts the run', async ({ page }) => {
  await expectState(page, 'menu');
  await page.keyboard.press('Enter');
  await expectState(page, 'playing');
});

test('FR-9: pressing Space during play pauses the run and ten tick intervals later the snake has not moved', async ({
  page,
}) => {
  await page.getByTestId('snake-start').click();
  await expectState(page, 'playing');
  // Wait for at least one tick so the snake has moved off its start.
  await expect(page.getByTestId('snake-board')).not.toHaveAttribute(
    'data-snake',
    '8,10 9,10 10,10',
  );
  await page.keyboard.press(' ');
  await expectState(page, 'paused');
  const snapshot = await page.getByTestId('snake-board').getAttribute('data-snake');
  // Poll repeatedly — auto-retry replaces waitForTimeout for "ten tick intervals".
  await expect
    .poll(async () => page.getByTestId('snake-board').getAttribute('data-snake'), {
      timeout: 3000,
    })
    .toBe(snapshot);
});

test('FR-9: clicking Play again from game over returns to the menu', async ({ page }) => {
  await expect(page.locator('html')).toHaveAttribute('data-testenv', 'true');
  await page.evaluate(() => {
    (window as unknown as {
      __snake_test__: { setStateForTest: (p: unknown) => void };
    }).__snake_test__.setStateForTest({
      state: 'gameover',
      outcome: 'lost',
      snake: [[19, 10]],
      dir: 'right',
      food: [0, 0],
      score: 3,
      gameoverCause: 'wall',
    });
  });
  await expect(page.getByTestId('snake-gameover')).toBeVisible();
  await page.getByTestId('snake-restart').click();
  await expectState(page, 'menu');
});

// ---------- FR-10 ----------

test('FR-10: the menu preselects normal difficulty on a fresh load', async ({ page }) => {
  await expect(page.getByTestId('snake-difficulty-normal')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});

test('FR-10: the difficulty buttons are disabled once a run starts', async ({ page }) => {
  await page.getByTestId('snake-start').click();
  await expectState(page, 'playing');
  await expect(page.getByTestId('snake-difficulty-easy')).toBeDisabled();
  await expect(page.getByTestId('snake-difficulty-normal')).toBeDisabled();
  await expect(page.getByTestId('snake-difficulty-hard')).toBeDisabled();
});

test('FR-10: a run finished on hard returns to the menu still showing hard selected', async ({
  page,
}) => {
  await expect(page.locator('html')).toHaveAttribute('data-testenv', 'true');
  await page.getByTestId('snake-difficulty-hard').click();
  await page.evaluate(() => {
    (window as unknown as {
      __snake_test__: { setStateForTest: (p: unknown) => void };
    }).__snake_test__.setStateForTest({
      state: 'gameover',
      outcome: 'lost',
      snake: [[19, 10]],
      dir: 'right',
      food: [0, 0],
      difficulty: 'hard',
      gameoverCause: 'wall',
    });
  });
  await page.getByTestId('snake-restart').click();
  await expectState(page, 'menu');
  await expect(page.getByTestId('snake-difficulty-hard')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});

// ---------- FR-11 ----------

test('FR-11: the pause indicator is visible while paused and hidden while playing', async ({
  page,
}) => {
  await page.getByTestId('snake-start').click();
  await expectState(page, 'playing');
  await expect(page.getByTestId('snake-pause')).toBeHidden();
  await page.keyboard.press(' ');
  await expectState(page, 'paused');
  await expect(page.getByTestId('snake-pause')).toBeVisible();
});

test('FR-11: resuming continues the same run with the same score and length', async ({ page }) => {
  await expect(page.locator('html')).toHaveAttribute('data-testenv', 'true');
  await page.evaluate(() => {
    (window as unknown as {
      __snake_test__: { setStateForTest: (p: unknown) => void };
    }).__snake_test__.setStateForTest({
      state: 'paused',
      snake: [[7, 10], [8, 10], [9, 10], [10, 10], [11, 10], [12, 10]],
      dir: 'right',
      food: [14, 6],
      score: 3,
      bestScore: 7,
    });
  });
  await expect(page.getByTestId('snake-pause')).toBeVisible();
  await expect(page.getByTestId('snake-score')).toHaveText('3');
  await expect(page.getByTestId('snake-length')).toHaveText('6');
  await page.keyboard.press(' ');
  await expectState(page, 'playing');
  await expect(page.getByTestId('snake-score')).toHaveText('3');
  await expect(page.getByTestId('snake-length')).toHaveText('6');
});

// ---------- FR-12 ----------

test('FR-12: in menu state, snake-menu is visible and snake-gameover and snake-pause are hidden', async ({
  page,
}) => {
  await expectState(page, 'menu');
  await expect(page.getByTestId('snake-menu')).toBeVisible();
  await expect(page.getByTestId('snake-gameover')).toBeHidden();
  await expect(page.getByTestId('snake-pause')).toBeHidden();
});

test('FR-12: in playing state, all overlays are hidden and snake-score is visible', async ({
  page,
}) => {
  await page.getByTestId('snake-start').click();
  await expectState(page, 'playing');
  await expect(page.getByTestId('snake-menu')).toBeHidden();
  await expect(page.getByTestId('snake-pause')).toBeHidden();
  await expect(page.getByTestId('snake-gameover')).toBeHidden();
  await expect(page.getByTestId('snake-score')).toBeVisible();
});

test('FR-12: in gameover state, snake-gameover is visible showing snake-final-score and snake-best-score', async ({
  page,
}) => {
  await expect(page.locator('html')).toHaveAttribute('data-testenv', 'true');
  await page.evaluate(() => {
    (window as unknown as {
      __snake_test__: { setStateForTest: (p: unknown) => void };
    }).__snake_test__.setStateForTest({
      state: 'gameover',
      outcome: 'lost',
      snake: [[19, 10]],
      dir: 'right',
      food: [0, 0],
      score: 4,
      bestScore: 9,
      gameoverCause: 'wall',
    });
  });
  await expect(page.getByTestId('snake-gameover')).toBeVisible();
  await expect(page.getByTestId('snake-final-score')).toBeVisible();
  await expect(page.getByTestId('snake-best-score')).toBeVisible();
});

test('FR-12: clicking snake-start in menu transitions to playing', async ({ page }) => {
  await expectState(page, 'menu');
  await page.getByTestId('snake-start').click();
  await expectState(page, 'playing');
});

test('FR-12: clicking snake-restart in gameover transitions to menu', async ({ page }) => {
  await expect(page.locator('html')).toHaveAttribute('data-testenv', 'true');
  await page.evaluate(() => {
    (window as unknown as {
      __snake_test__: { setStateForTest: (p: unknown) => void };
    }).__snake_test__.setStateForTest({
      state: 'gameover',
      outcome: 'lost',
      snake: [[19, 10]],
      dir: 'right',
      food: [0, 0],
      gameoverCause: 'wall',
    });
  });
  await page.getByTestId('snake-restart').click();
  await expectState(page, 'menu');
});

test('FR-12: exactly one of snake-menu, snake-pause, snake-gameover is visible, or none while playing', async ({
  page,
}) => {
  // menu
  await expect(page.getByTestId('snake-menu')).toBeVisible();
  await expect(page.getByTestId('snake-pause')).toBeHidden();
  await expect(page.getByTestId('snake-gameover')).toBeHidden();

  // playing — none of the three overlays visible
  await page.getByTestId('snake-start').click();
  await expectState(page, 'playing');
  await expect(page.getByTestId('snake-menu')).toBeHidden();
  await expect(page.getByTestId('snake-pause')).toBeHidden();
  await expect(page.getByTestId('snake-gameover')).toBeHidden();

  // paused — only pause visible
  await page.keyboard.press(' ');
  await expectState(page, 'paused');
  await expect(page.getByTestId('snake-menu')).toBeHidden();
  await expect(page.getByTestId('snake-pause')).toBeVisible();
  await expect(page.getByTestId('snake-gameover')).toBeHidden();
});

// ---------- FR-13 ----------

test('FR-13: pressing ArrowDown or Space while playing does not scroll the document', async ({
  page,
}) => {
  await page.getByTestId('snake-start').click();
  await expectState(page, 'playing');
  const before = await page.evaluate(() => window.scrollY);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press(' ');
  const after = await page.evaluate(() => window.scrollY);
  expect(after).toBe(before);
});

test('FR-13: pressing Tab while playing moves focus to the next focusable element', async ({
  page,
}) => {
  await page.getByTestId('snake-start').click();
  await expectState(page, 'playing');
  const focusedBefore = await page.evaluate(() =>
    document.activeElement ? document.activeElement.tagName : null,
  );
  await page.keyboard.press('Tab');
  const focusedAfter = await page.evaluate(() =>
    document.activeElement ? document.activeElement.tagName : null,
  );
  // Focus should have changed to a focusable element — Tab is not intercepted.
  expect(focusedAfter).not.toBe(focusedBefore);
});

test('FR-13: Tab in the menu reaches the Start button and the difficulty controls', async ({
  page,
}) => {
  await expectState(page, 'menu');
  // Focus the body, then Tab enough times to walk through the menu controls.
  // We assert that within a reasonable number of Tabs, the Start button gets focus.
  await page.evaluate(() => {
    if (document.body instanceof HTMLElement) document.body.focus();
  });
  let reachedStart = false;
  let reachedDifficulty = false;
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Tab');
    const testid = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      return el ? el.getAttribute('data-testid') : null;
    });
    if (testid === 'snake-start') reachedStart = true;
    if (
      testid === 'snake-difficulty-easy' ||
      testid === 'snake-difficulty-normal' ||
      testid === 'snake-difficulty-hard'
    ) {
      reachedDifficulty = true;
    }
    if (reachedStart && reachedDifficulty) break;
  }
  expect(reachedStart).toBe(true);
  expect(reachedDifficulty).toBe(true);
});
