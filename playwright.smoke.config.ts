import { defineConfig } from '@playwright/test';
/** One start of the release build (dist) with software WebGL, so that it also runs on a CI machine without a graphics card. */
const url = 'http://127.0.0.1:4175/istanbul-two-sides/';
export default defineConfig({
  testDir: 'tests/smoke', outputDir: 'test-results', timeout: 960_000, retries: 0, reporter: 'list',
  use: { baseURL: url, channel: process.env.E2E_CHANNEL, viewport: { width: 640, height: 360 }, launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] } },
  webServer: { command: 'npx vite preview --port 4175', url, reuseExistingServer: false, timeout: 60_000 },
});
