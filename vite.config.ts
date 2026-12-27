import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';

/** GitHub Pages serves the project below /istanbul-two-sides/; BASE_PATH=./ makes the portable package. */
const BASE = process.env.BASE_PATH ?? '/istanbul-two-sides/';

/** Only same-origin content: nothing is loaded from other servers. Added to builds only, the dev server needs inline code. */
const CSP = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' data: blob:; object-src 'none'; base-uri 'none'; form-action 'none'";

/** Shown in the menu; the commit is known only to builds on GitHub. */
const VERSION = `v${(JSON.parse(readFileSync('package.json', 'utf8')) as { version: string }).version}`, COMMIT = process.env.GITHUB_SHA?.slice(0, 7) ?? '';

export default defineConfig(({ command, isPreview }) => ({
  base: command === 'build' || isPreview ? BASE : '/',
  define: { 'import.meta.env.GAME_VERSION': JSON.stringify(VERSION), 'import.meta.env.GAME_COMMIT': JSON.stringify(COMMIT) },
  server: { host: '127.0.0.1', port: 5173, strictPort: true },
  preview: { host: '127.0.0.1', port: 4173, strictPort: true },
  worker: { format: 'es' },
  // FAST=1 rebuilds only the code, so that a running preview server does not lock the copied assets (Windows)
  build: { copyPublicDir: !process.env.FAST, emptyOutDir: !process.env.FAST, target: 'es2022', chunkSizeWarningLimit: 6000, sourcemap: false },
  plugins: [{ name: 'csp', apply: 'build', transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' }] }],
}));
