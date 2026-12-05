import { defineConfig, devices } from '@playwright/test';

const port = Number(process.env.PW_PORT ?? process.env.PORT ?? 5173);
// Prefer 127.0.0.1: on Windows, `localhost` often hits ::1 first and hangs
// when Vite's IPv6 accept path is wedged (IPv4 still returns 200).
const host = process.env.PW_HOST ?? '127.0.0.1';
const baseURL = `http://${host}:${port}`;

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: [['list']],
  use: {
    baseURL,
    trace: 'on-first-retry',
    viewport: { width: 1280, height: 720 },
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: `bun run dev -- --port ${port} --strictPort --host ${host}`,
    url: baseURL,
    // Local `bd` / vite often already holds 5173; reuse it. CI always boots fresh.
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
