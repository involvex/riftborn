import { expect, test } from '@playwright/test';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

/**
 * GitHub Pages guard (Slice 6): build the production bundle exactly
 * like .github/workflows/pages.yml (--base /riftborn/play/), serve
 * dist-play/ under that prefix, and assert boot stays light:
 *  - ready arrives while hub music is still held (lazy, off-path)
 *  - non-music bytes before ready <= BOOT_PAYLOAD_BUDGET_BYTES
 *  - no failed requests, and no music .wav request (OGG primary)
 */
// Measured baseline 11,755,297 B (141 requests, excl. music);
// budget leaves ~25% headroom for asset growth.
const BOOT_PAYLOAD_BUDGET_BYTES = 14 * 1024 * 1024;
const PORT = 4181;
const PREFIX = '/riftborn/play/';
const distPlay = path.resolve('dist-play');

const MIME: Record<string, string> = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.ttf': 'font/ttf',
  '.css': 'text/css',
};

let server: http.Server;

test.beforeAll(async () => {
  execSync('bunx vite build --base /riftborn/play/ --outDir dist-play', {
    cwd: path.resolve('.'),
    stdio: 'pipe',
    timeout: 180_000,
  });
  server = http.createServer((req, res) => {
    const urlPath = decodeURIComponent(
      new URL(req.url ?? '/', 'http://127.0.0.1').pathname,
    );
    if (!urlPath.startsWith(PREFIX)) {
      res.writeHead(404).end('outside /riftborn/play/');
      return;
    }
    let rel = urlPath.slice(PREFIX.length);
    if (rel === '' || rel.endsWith('/')) rel += 'index.html';
    const file = path.resolve(distPlay, rel);
    if (
      !file.startsWith(distPlay) ||
      !fs.existsSync(file) ||
      fs.statSync(file).isDirectory()
    ) {
      res.writeHead(404).end(`missing ${rel}`);
      return;
    }
    const type = MIME[path.extname(file)] ?? 'application/octet-stream';
    res.writeHead(200, { 'content-type': type });
    fs.createReadStream(file).pipe(res);
  });
  await new Promise<void>((resolve) =>
    server.listen(PORT, '127.0.0.1', resolve),
  );
});

test.afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

test.describe('github pages bundle', () => {
  test('boots under /play/ within payload budget, music lazy', async ({
    page,
  }) => {
    test.slow();

    type Entry = { url: string; bytes: number; status: number };
    const entries: Entry[] = [];
    page.on('response', (resp) => {
      void resp
        .body()
        .then((body) =>
          entries.push({
            url: resp.url(),
            bytes: body.length,
            status: resp.status(),
          }),
        )
        .catch(() => undefined);
    });

    // Hold hub music behind a gate: ready must arrive without it.
    let releaseGate!: () => void;
    const gate = new Promise<void>((resolve) => {
      releaseGate = resolve;
    });
    let musicHeld = false;
    await page.route('**/assets/audio/music/hub.*', async (route) => {
      musicHeld = true;
      await gate;
      await route.continue();
    });

    try {
      await page.goto(`http://127.0.0.1:${PORT}/riftborn/play/?smoke=1`);
      await page.waitForFunction(
        () => window.__RIFTBORN?.ready === true,
        null,
        {
          timeout: 60_000,
        },
      );
      // Let in-flight response bodies land before accounting
      // (generous settle: CI disks/networks vary, flake here
      // would read as a budget failure).
      await page.waitForTimeout(1500);
    } finally {
      releaseGate();
    }

    const isMusic = (u: string) => u.includes('/audio/music/');
    const bootEntries = entries.filter((e) => !isMusic(e.url));
    const bootBytes = bootEntries.reduce((sum, e) => sum + e.bytes, 0);
    const failures = entries.filter((e) => e.status >= 400);
    const musicWav = entries.filter(
      (e) => isMusic(e.url) && e.url.endsWith('.wav'),
    );
    console.log(
      `pages boot payload (excl. music): ${bootBytes} bytes across ${bootEntries.length} requests; music requests: ${entries.filter((e) => isMusic(e.url)).length}, musicHeld=${musicHeld}`,
    );

    expect(musicHeld).toBe(true);
    expect(failures).toEqual([]);
    expect(musicWav).toEqual([]);
    expect(bootBytes).toBeLessThanOrEqual(BOOT_PAYLOAD_BUDGET_BYTES);
    await expect(page.locator('#boot-loader')).toHaveCount(0);
  });
});
