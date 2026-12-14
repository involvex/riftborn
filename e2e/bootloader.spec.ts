import { expect, test } from '@playwright/test';

test.describe('boot loader', () => {
  test('shows progress while assets load, overlay removed at boot', async ({
    page,
  }) => {
    test.slow();

    // Hold the hub music request so loading visibly occupies a while;
    // the pre-JS #boot-loader in index.html must report progress, not
    // sit as a blank screen (the GitHub Pages complaint this fixes).
    let delayed = false;
    await page.route('**/assets/audio/music/hub.wav', async (route) => {
      delayed = true;
      await new Promise((resolve) => setTimeout(resolve, 4000));
      await route.continue();
    });

    await page.goto('/?smoke=1');

    // Poll until the delayed request has engaged AND a sub-100%
    // progress reading was sampled while it was held. (Progress alone
    // is not enough: sprites report <100% long before audio queues.)
    let sawProgress = false;
    let sawUnder100AfterDelay = false;
    const deadline = Date.now() + 30_000;
    while (Date.now() < deadline) {
      const pct = await page
        .locator('#boot-loader-pct')
        .textContent()
        .catch(() => null);
      if (pct && /^\d+%$/.test(pct.trim())) {
        sawProgress = true;
        if (delayed && pct.trim() !== '100%') sawUnder100AfterDelay = true;
      }
      if (delayed && sawUnder100AfterDelay) break;
      const ready = await page
        .evaluate(() => window.__RIFTBORN?.ready === true)
        .catch(() => false);
      if (ready) break;
      await page.waitForTimeout(200);
    }

    expect(delayed).toBe(true);
    expect(sawProgress).toBe(true);

    await page.waitForFunction(() => window.__RIFTBORN?.ready === true, null, {
      timeout: 30_000,
    });
    await expect(page.locator('#boot-loader')).toHaveCount(0);
  });
});
