# Testing

## Static checks and unit tests

```bash
npm run typecheck
npm run lint
npm test                  # 229 unit tests (Vitest)
npm run assets:validate
```

Unit tests cover the road network and lane graph, traffic rules, signals, pedestrians, wildlife and ships, leg IK and faces, the city generator, landmarks, mission rules and positions, ferries, wanted-level rules, saves, settings and vehicle entry.

## Release build checks

```bash
npm run build
npm run check:dist
npx playwright install chromium   # once
npm run test:smoke
```

`check:dist` fails if the build contains the inspection handle, source-map links, local paths or unwanted files. The smoke test opens the release build with software WebGL and expects the main menu without console errors or failed requests. Without a graphics card it can take many minutes (timeout 16 minutes).

## Browser tests

```bash
npm run test:e2e
```

They need an installed Google Chrome and a real GPU; the launch flags (`--use-angle=d3d11`) are written for Windows. They build their own copy with the inspection handle (`dist-e2e/`) and play the game: walking, driving, both bridges, streaming between districts, traffic, police, saves, menus, photo mode, city tour, the walk from Galata to Taksim, the red tram, Levent and Maslak, and all missions. `E2E_PORT` and `E2E_CHANNEL` override the port and browser; with `E2E_REUSE=1` the tests use a server that already runs there. The run takes a long time and should not share the graphics card with other work.

Last local run (2026-12-29): 62 of 62 browser tests and 210 of 210 unit tests passed.

`E2E_FPS=20` limits the frame rate of the browser tests, so that the computer stays usable.

### Phones and tablets

`tests/e2e/mobile.spec.ts` runs the game in a phone-sized window with real touch events of the browser (Chrome DevTools Protocol), several fingers at a time: walking while looking, driving, menus, map with two fingers, ferry and tram, a turned phone, the background, a lost graphics context, and mission 1 from start to reward. This is **emulation on a desktop graphics card**, not a test on a phone; [MOBILE_SUPPORT.md](MOBILE_SUPPORT.md) lists what it cannot show. `tests/unit/mobile.test.ts` holds the literal values of the desktop presets, so that nothing done for phones changes them.

## What CI runs

CI runs on Linux: typecheck, lint, unit tests, asset check, build, `check:dist` and the smoke test. It does **not** run the browser tests, because its machines have no suitable GPU. Run them locally before changing anything visible or anything in physics, streaming or gameplay.

## Not covered

Real phones and tablets, sound, subjective driving feel and browsers other than Chrome are not verified by the automated tests.
