// The smoke-lineup pages (/smokes/, /pt/smokes/) and their interactive demo.
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const PAGES = ['/smokes/', '/pt/smokes/'];

test.beforeEach(async ({ page }, testInfo) => {
  const problems = [];
  page.on('console', msg => { if (msg.type() === 'error') problems.push(`console: ${msg.text()}`); });
  page.on('pageerror', err => problems.push(`pageerror: ${err.message}`));
  page.on('response', res => {
    if (res.url().startsWith('http://127.0.0.1') && res.status() >= 400) problems.push(`HTTP ${res.status()} ${res.url()}`);
  });
  testInfo.problems = problems;
});

test.afterEach(async ({}, testInfo) => {
  expect(testInfo.problems, 'console errors / failed requests').toEqual([]);
});

test('home cards link to the smoke page in each language', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.project[data-project="cs-smokes"] a[href="/smokes/"]')).toHaveCount(1);
  await page.goto('/pt/');
  await expect(page.locator('.project[data-project="cs-smokes"] a[href="/pt/smokes/"]')).toHaveCount(1);
});

for (const url of PAGES) {
  test(`${url} renders, links resolve, carries the notice`, async ({ page, request }) => {
    await page.goto(url);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.locator('footer')).toContainText('Valve');
    await expect(page.locator('footer')).toContainText('NC1107');
    const device = page.viewportSize().width;
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(device);
    const hrefs = await page.$$eval('a[href^="/"]', as => [...new Set(as.map(a => a.getAttribute('href').split('#')[0]))]);
    for (const href of hrefs) expect((await request.get(href)).status(), href).toBe(200);
  });

  test(`${url}: the search section's figures load and the nav link reaches it`, async ({ page }) => {
    await page.goto(url);
    const figs = page.locator('#search .smoke-figs img');
    await expect(figs).toHaveCount(2);
    for (const img of await figs.all()) {
      await img.scrollIntoViewIfNeeded();
      await expect.poll(() => img.evaluate(el => el.complete && el.naturalWidth)).toBe(960);
    }
    await expect(page.locator('nav a[href="#search"]')).toHaveCount(1);
  });

  test(`${url}: demo switches lineups and the error slider changes the result`, async ({ page }) => {
    await page.goto(url);
    const picks = page.locator('.smoke-pick');
    await expect(picks).toHaveCount(4);
    await expect(picks.first()).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('[data-role="caption"]')).not.toBeEmpty();
    await picks.nth(3).click();
    await expect(page.locator('[data-role="view"]')).toHaveAttribute('src', /scene_catwalk\.webp$/);
    await expect(picks.nth(3)).toHaveAttribute('aria-pressed', 'true');
    const p = page.locator('[data-role="p-out"]');
    await page.locator('#smoke-error').fill('1');
    await expect(p).toHaveText('100%');
    await page.locator('#smoke-error').fill('5');
    await expect(p).not.toHaveText('100%');
    // all three camera views draw the smoke once the grenade lands
    for (const role of ['mine', 'front', 'theirs']) {
      await page.locator(`[data-role="${role}"]`).scrollIntoViewIfNeeded();
      await expect.poll(() => page.$eval(`[data-role="${role}"]`, c => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 40) n++; return n / (d.length / 4); }), { timeout: 20_000 }).toBeGreaterThan({ mine: .001, front: .02, theirs: .3 }[role]);
    }
    // the picture/depth slider moves the divider
    await page.locator('.sm-range').fill('20');
    expect(await page.locator('.sm-cmp').evaluate(e => e.style.getPropertyValue('--x'))).toBe('20%');
    // the map canvas is drawn (not blank)
    const lit = await page.$eval('.smoke-map', c => {
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 0) n++;
      return n;
    });
    expect(lit).toBeGreaterThan(10000);
  });

  for (const scheme of ['light', 'dark']) {
    test(`${url}: no serious accessibility violations (${scheme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto(url);
      await expect(page.locator('.smoke-pick')).toHaveCount(4);
      const results = await new AxeBuilder({ page }).analyze();
      const serious = results.violations.filter(v => ['serious', 'critical'].includes(v.impact));
      expect(serious.map(v => `${v.id}: ${v.nodes.length} node(s) — ${v.help}`)).toEqual([]);
    });
  }
}
