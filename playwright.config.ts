import { defineConfig } from '@playwright/test';
/** Real Chrome on the real GPU against the production build. Two workers: more would only measure GPU contention. */
// The tests use their own build (mode e2e, with the inspection handle) under the same sub-path as GitHub Pages.
const port = Number(process.env.E2E_PORT ?? 4174), url = `http://127.0.0.1:${port}/istanbul-two-sides/`;
export default defineConfig({
  testDir: 'tests/e2e', outputDir: 'test-results', timeout: 170_000, workers: 2, fullyParallel: true, retries: 0, reporter: [['list'], ['json', { outputFile: 'test-results/e2e.json' }]],
  use: { baseURL: url, channel: process.env.E2E_CHANNEL ?? 'chrome', viewport: { width: 1280, height: 720 }, launchOptions: { args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] } },
  webServer: { command: `npx vite build --mode e2e --outDir dist-e2e && npx vite preview --port ${port} --outDir dist-e2e`, url, reuseExistingServer: !!process.env.E2E_REUSE, timeout: 180_000 },
});
