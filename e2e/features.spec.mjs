// Breadth check: every relax game, ambient sounds, pet, achievements, wellness plan, settings.
export const name = 'features';

const GAMES = [
  'Bubble Pop', 'Breathing Sync', 'Color Zen', 'Zen Garden', 'Block Puzzle', 'Memory Match', 'Number Flow',
  'Pattern Trace', 'Word Calm', 'Tap Rhythm', 'Sliding Puzzle', 'Reaction Tap', 'Tic-Tac-Zen', 'Math Calm',
  'Dot Connect', 'Falling Leaves',
];

export const run = async (s, base) => {
  const { page, context, step, go } = s;

  await page.goto(base + '/');
  await page.getByRole('button', { name: /skip for now/i }).click();
  await s.onboard('Gamer');

  const home = async () => {
    // Close whatever overlay is open by reloading Home (network briefly on for the reload).
    await context.setOffline(false);
    await page.goto(base + '/');
    await page.getByText(/How are you feeling today\?|Today you felt/).first().waitFor();
    await context.setOffline(true);
  };

  await context.setOffline(true);
  for (const game of GAMES) {
    await step(`game: ${game}`, async () => {
      await page.getByText('Games', { exact: true }).first().click();
      const more = page.getByText(/Show all 16 games/);
      if (await more.count()) await more.click();
      const card = page.getByText(game, { exact: true }).first();
      await card.scrollIntoViewIfNeeded();
      await card.click();
      await page.waitForTimeout(1200);
      for (let i = 0; i < 3; i++) await page.mouse.click(195, 420 + i * 30);
      await page.waitForTimeout(300);
    });
    await home();
  }

  await step('ambient sounds sheet', async () => {
    const more = page.getByText('More', { exact: true });
    if (await more.count()) await more.first().click();
    await page.getByText('Sounds', { exact: true }).first().click();
    await page.waitForTimeout(800);
  });
  await home();

  await step('virtual pet: feed', async () => {
    await go('/mindbuddy');
    await page.getByRole('button', { name: /feed/i }).first().click();
    await page.waitForTimeout(600);
  });
  await step('achievements page', async () => {
    await go('/achievements');
    await page.getByText(/achievement|badge/i).first().waitFor();
  });
  await step('wellness plan page', async () => {
    await go('/wellness-plan');
    await page.waitForTimeout(800);
  });
  await step('notification settings page', async () => {
    await go('/profile');
    await page.getByText('Notifications', { exact: true }).first().click();
    await page.waitForTimeout(600);
  });
};
