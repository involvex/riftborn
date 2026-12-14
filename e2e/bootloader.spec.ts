import { expect, test } from '@playwright/test';

test.describe('boot loader', () => {
  test('boots without waiting for music; overlay removed, lazy load proceeds', async ({
    page,
  }) => {
    test.slow();

    // Music WAVs are no longer in BootScene preload (Slice 2): hold
    // hub music (ogg primary) behind a gate the test controls. Boot must reach ready
    // while the gate is still closed, and the lazy request must have
    // been kicked off by playMusic at boot.
    let releaseGate!: () => void;
    const gate = new Promise<void>((resolve) => {
      releaseGate = resolve;
    });
    let requestSeen = false;
    let released = false;
    let requestedUrl = '';
    await page.route('**/assets/audio/music/hub.*', async (route) => {
      requestSeen = true;
      requestedUrl = route.request().url();
      await gate;
      released = true;
      await route.continue();
    });

    await page.goto('/?smoke=1');

    // Ready while hub music is still held = music off the critical path.
    await page.waitForFunction(() => window.__RIFTBORN?.ready === true, null, {
      timeout: 30_000,
    });
    await expect.poll(() => requestSeen).toBe(true);
    // OGG primary: Chromium decodes Vorbis, so the .ogg URL wins
    // over the .wav fallback.
    expect(requestedUrl).toMatch(/hub\.ogg(\?.*)?$/);
    expect(released).toBe(false);
    await expect(page.locator('#boot-loader')).toHaveCount(0);

    // Releasing the network lets the lazy load complete in background.
    releaseGate();
    await expect.poll(() => released).toBe(true);
  });
});
