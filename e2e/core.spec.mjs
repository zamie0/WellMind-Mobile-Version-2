// Core offline flows: profile, PIN, persistence, assessments, MindBuddy, Support, profile isolation.
export const name = 'core';

export const run = async (s, base) => {
  const { page, context, step, go, typePin } = s;
  const nav = async (label) => {
    const link = page.getByRole('link', { name: new RegExp(`^${label}$`, 'i') });
    if (await link.count()) await link.first().click();
    else await go('/' + label.toLowerCase());
  };

  await step('first launch shows offline profile gate', async () => {
    await page.goto(base + '/');
    await page.getByText('Offline edition: no account or internet needed').waitFor({ timeout: 10000 });
  });

  await step('first-launch prompt lists only notifications and can be skipped', async () => {
    await page.getByText('Allow WellMind access').waitFor({ timeout: 5000 });
    if (await page.getByText(/camera|microphone/i).count()) throw new Error('camera/mic still requested');
    await page.getByRole('button', { name: /skip for now/i }).click();
    await page.getByText('Allow WellMind access').waitFor({ state: 'hidden' });
  });

  // From here on the network is disabled except for full page reloads (the browser build has no service worker).
  await context.setOffline(true);

  await step('create profile, set PIN, complete onboarding (offline)', async () => {
    await s.onboard('Aina', { pin: '135790' });
    const name = await page.getByText('Aina').first().textContent();
    if (!name) throw new Error('profile name not shown');
  });

  await step('log a mood check-in; streak shows 1', async () => {
    await page.getByText('How are you feeling today?').click();
    await page.getByRole('button', { name: /anxious/i }).first().click();
    await page.getByRole('button', { name: /save mood/i }).click();
    await page.getByText('Today you felt').waitFor();
    await page.locator('text=/^1$/').first().waitFor({ timeout: 5000 });
  });

  await step('write a journal entry', async () => {
    await page.getByRole('button', { name: /^journal$/i }).first().click();
    await page.getByPlaceholder(/express your thoughts/i).fill('Offline journal entry from the browser test');
    await page.getByRole('button', { name: /save entry/i }).click();
    await page.waitForTimeout(500);
    await page.keyboard.press('Escape');
  });

  await context.setOffline(false);
  await step('restart requires PIN; wrong PIN rejected', async () => {
    await page.goto(base + '/');
    await page.getByText(/welcome back, aina/i).waitFor({ timeout: 10000 });
    await typePin('000000');
    await page.getByText(/incorrect pin/i).waitFor({ timeout: 5000 });
  });
  await step('correct PIN unlocks; mood persisted', async () => {
    await page.waitForTimeout(300);
    await typePin('135790');
    await page.getByText('Today you felt').waitFor({ timeout: 10000 });
    await page.getByText('Anxious').first().waitFor();
  });
  await context.setOffline(true);

  await step('journal entry persisted after restart', async () => {
    await page.getByRole('button', { name: /^journal$/i }).first().click();
    await page.getByRole('button', { name: /history/i }).click();
    await page.getByText('Offline journal entry from the browser test').waitFor({ timeout: 5000 });
    await page.keyboard.press('Escape');
  });

  await context.setOffline(false);
  await step('re-open app (reload + PIN)', async () => {
    await page.goto(base + '/');
    await typePin('135790');
    await page.getByText('Today you felt').waitFor({ timeout: 10000 });
  });
  await context.setOffline(true);

  await step('PHQ-9 with item 9 > 0 shows crisis lines', async () => {
    await page.getByText('Assessments', { exact: true }).first().click();
    await page.getByText('Depression Check (PHQ-9)').click();
    for (let i = 0; i < 8; i++) {
      await page.getByRole('button', { name: /Not at all$/ }).click();
      await page.waitForTimeout(150);
    }
    await page.getByRole('button', { name: /Several days$/ }).click();
    await page.getByText(/better off dead or hurting yourself/i).first().waitFor({ timeout: 5000 });
    await page.getByText('03-7627 2929').first().waitFor();
  });

  await step('Insights renders offline (smartwatch card shows Android-only message)', async () => {
    await go('/');
    await nav('Insights');
    await page.getByText(/smartwatch/i).first().waitFor({ timeout: 5000 });
  });

  await step('Mindfulness exercise opens', async () => {
    await nav('Mindful');
    await page.getByText('Box Breathing').first().click();
    await page.waitForTimeout(800);
  });

  await step('Support tab explains counselor chat is disabled', async () => {
    await go('/');
    await nav('Support');
    await page.getByText(/counselor chat is not available in the offline edition/i).waitFor({ timeout: 5000 });
    await page.getByText('03-7627 2929').first().waitFor();
  });

  await step('MindBuddy chat discloses offline; crisis message opens helplines', async () => {
    await nav('MindBuddy');
    await page.getByRole('button', { name: /chat|talk/i }).first().click();
    await page.getByText(/This is not AI and not a counselor/i).waitFor({ timeout: 5000 });
    await page.getByPlaceholder(/talk to/i).fill('i want to die lol');
    await page.keyboard.press('Enter');
    await page.getByText(/You Matter\. Help is Here\./i).waitFor({ timeout: 5000 });
    await page.getByRole('button', { name: /i'm safe — dismiss/i }).click();
    await page.getByPlaceholder(/talk to/i).fill('I am so happy today');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(500);
  });

  await step('second profile cannot see first profile data', async () => {
    await page.getByRole('button', { name: /^close$/i }).first().click().catch(() => {});
    await go('/');
    await nav('Profile');
    await page.getByText(/lock & switch profile/i).click();
    await page.getByText(/welcome back, aina/i).waitFor({ timeout: 5000 });
    await page.getByRole('button', { name: /profiles/i }).click();
    await page.getByRole('button', { name: /add another profile/i }).click();
    await s.onboard('Ben');
    await page.getByRole('button', { name: /^journal$/i }).first().click();
    const history = await page.getByRole('button', { name: /history/i }).innerText();
    if (!/\(0\)/.test(history)) throw new Error(`Ben sees journal entries: ${history}`);
  });
};
