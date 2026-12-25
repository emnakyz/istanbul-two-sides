# Contributing

Bug reports and suggestions are welcome through [Issues](https://github.com/emnakyz/istanbul-two-sides/issues). Issues are public: do not post personal data. Security problems go through [SECURITY.md](SECURITY.md).

## Setup

Node.js `^20.19`, `^22.13` or `>=24`.

```bash
npm ci
npm run dev
```

## Before a pull request

```bash
npm run typecheck
npm run lint
npm test
npm run assets:validate
npm run build
npm run check:dist
```

For visible changes, or changes to physics, streaming or gameplay, also run `npm run test:e2e` if you can (see [docs/TESTING.md](docs/TESTING.md)), or attach a screenshot.

## Rules

- Keep changes small and focused. Discuss larger features in an issue first.
- Text shown in the game is Turkish; code and documentation are English.
- Add no asset without its author, source and licence in [ASSET_LICENSES.md](ASSET_LICENSES.md).
- Mission, pier and stop positions must be on land; the unit tests check them.
- Engine packages (`three`, its types) are upgraded by hand and need the browser tests on a real GPU.
- Contributions are accepted under the repository's licence (see [LICENSE](LICENSE)).
