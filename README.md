![ISTANBUL: TWO SIDES](docs/images/hero.jpg)

# ISTANBUL: TWO SIDES

**Two continents. One city. An open world in your browser.**

An open-world 3D browser game set across two continents in Istanbul, built with Three.js, TypeScript and Rapier Physics. Explore the city, drive vehicles, cross the Bosphorus, travel by ferry and complete story-driven missions.

English | [Türkçe](README.tr.md)

> **In-game text and dialogue are in Turkish.** The interface, missions and conversations have no English translation yet.

## Play now

[![Play in the browser](https://img.shields.io/badge/Play_now-in_your_browser-2ea44f?style=for-the-badge)](https://emnakyz.github.io/istanbul-two-sides/)

**https://emnakyz.github.io/istanbul-two-sides/**

Requirements: a browser with WebGL2 and hardware acceleration (developed and tested with Chrome on a desktop) and a first download of about 70 MB. On a computer it is played with keyboard and mouse.

**Phones and tablets (new, experimental):** touch controls, own layout and graphics profiles. So far this was tested in emulation only, not on real devices; a current phone and Wi-Fi are recommended. Details: [docs/MOBILE_SUPPORT.md](docs/MOBILE_SUPPORT.md).

[Releases](https://github.com/emnakyz/istanbul-two-sides/releases)

[![CI](https://github.com/emnakyz/istanbul-two-sides/actions/workflows/ci.yml/badge.svg)](https://github.com/emnakyz/istanbul-two-sides/actions/workflows/ci.yml)
![Three.js](https://img.shields.io/badge/Three.js-0.187-000000?logo=threedotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-6.0-3178C6?logo=typescript&logoColor=white)
![Rapier](https://img.shields.io/badge/Rapier-0.21-7a4fd0)
![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)

## Screenshots

| | |
|---|---|
| ![Driving on a phone](docs/images/30-phone-driving.jpg) Driving on a phone | ![On foot on a phone](docs/images/31-phone-on-foot.jpg) On foot on a phone |
| ![The road tunnel under the Bosphorus](docs/images/29-tunnel-niche.jpg) The road tunnel under the Bosphorus | ![Tunnel entrance below Sultanahmet](docs/images/27-tunnel-portal-night.jpg) Tunnel entrance below Sultanahmet |
| ![The second bridge at dusk](docs/images/21-second-bridge.jpg) The second bridge at dusk | ![The quay of Göksu](docs/images/22-goksu-quay.jpg) The quay of Göksu |
| ![Crossing to Asia](docs/images/23-second-bridge-day.jpg) Crossing to Asia | ![A street cat of Ortaköy](docs/images/25-street-cat.jpg) A street cat of Ortaköy |
| ![Levent](docs/images/17-levent.jpg) Levent | ![Maslak from the viaduct](docs/images/18-viaduct.jpg) Maslak from the viaduct |
| ![Maslak in the rain](docs/images/19-maslak-rain.jpg) Maslak in the rain | ![The towers seen from the bridge](docs/images/20-skyline.jpg) The towers seen from the bridge |
| ![Taksim Square](docs/images/13-taksim-square.jpg) Taksim Square | ![İstiklal Avenue](docs/images/14-istiklal-avenue.jpg) İstiklal Avenue |
| ![The red tram](docs/images/15-red-tram.jpg) The red tram | ![The red tram in the rain](docs/images/16-red-tram-rain.jpg) The red tram in the rain |
| ![Panorama](docs/images/01-panorama.jpg) Panorama | ![Bosphorus bridge](docs/images/02-bosphorus-bridge.jpg) Bosphorus bridge |
| ![European side](docs/images/03-european-side.jpg) European side | ![Pendik marina](docs/images/04-pendik-marina.jpg) Pendik marina |
| ![Galata Tower](docs/images/05-galata-tower.jpg) Galata Tower | ![Sultanahmet](docs/images/06-sultanahmet.jpg) Sultanahmet |
| ![Driving](docs/images/07-driving.jpg) Driving | ![Character and car](docs/images/08-character-and-car.jpg) Character and car |
| ![Night](docs/images/09-night.jpg) Night | ![Rain](docs/images/10-rain.jpg) Rain |
| ![Ferry](docs/images/11-ferry.jpg) Ferry | ![Police](docs/images/12-police.jpg) Police |

## Gameplay features

- Sixteen story missions about the search for a missing friend, Selim, and what follows.
- On foot: walk, run, jump, talk, pick things up.
- Cars you can enter, drive, damage and recover.
- Three road bridges, two of them over the Bosphorus, a road tunnel below it, and two ferry lines across the water.
- A business district with sixteen towers of their own design and an elevated road you can drive on.
- The nostalgic red tram of İstiklal Avenue: get in at an open door, walk about inside, get off at the next stop.
- Traffic with signals, pedestrians who look at shop windows, trams, ships, gulls, pigeons, and street cats that come to you when you stand still.
- A wanted level with police patrols.
- Day and night, clear, cloudy and rainy weather.
- Full map with waypoints, minimap, photo mode and a cinematic city tour.
- Automatic and manual saving in the browser, with export and import of save files.

Details: [docs/GAMEPLAY.md](docs/GAMEPLAY.md).

## Playable districts

The city is compressed and fictionalised. It is inspired by Istanbul and is **not** a digital twin or a map you can navigate by.

| Area | Districts |
|---|---|
| Asian side | Pendik (start), Kartal, Maltepe, Bostancı, Kadıköy and Moda, Üsküdar, Beylerbeyi, Kandilli and Anadoluhisarı, Kavacık |
| European side | Ortaköy, Beşiktaş, Dolmabahçe and Kabataş, Karaköy, Galata, İstiklal Avenue (pedestrians only), Taksim, Şişli, Levent, Maslak |
| Historic peninsula | Eminönü, Sirkeci, Gülhane, Sultanahmet, Sarayburnu |

## Technical architecture

A static web application: no game server and no accounts. TypeScript modules in `src/`, Three.js for rendering, Rapier (WebAssembly) for physics, Vite for the build. City geometry is generated at run time from a plan, in Web Workers.

Module map and further diagrams: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## World streaming

The city is cut into 128 m chunks. Workers generate geometry; the main thread adds meshes and colliders within a small time budget per frame. Chunks that are not loaded are drawn from one coarse mesh of the whole city.

```mermaid
flowchart LR
    P[Player position and velocity] --> S[CityStream]
    S -->|jobs| W[Up to three generator workers]
    W -->|transferable buffers| S
    S --> B[Base chunk: visible geometry and collision data]
    S --> N[Near chunk: fine detail]
    B --> C[Colliders, built within 2.5 ms per frame]
    C --> R{Ground under the player solid?}
    R -->|yes| SIM[Simulation runs]
    R -->|no| WAIT[Simulation waits]
    S --> F[Coarse far-city mesh for everything else]
```

## Vehicle physics

Cars are Rapier rigid bodies with a ray-cast vehicle controller: four-wheel suspension, power-limited engine, speed-sensitive steering, brakes and handbrake, air and rolling resistance, impact damage, and recovery to the road when overturned or in the sea. Buses, vans and other types have their own mass and power settings.

## Character animation

Skinned characters on one shared skeleton. Walking and running are blended with a shared phase so the feet stay in step; a two-bone IK pass plants feet on slopes and kerbs; faces blink, look and move the jaw for people near the player. Getting into a car moves the body through the door to the wheel.

## Traffic

Cars follow a lane graph with the Intelligent Driver Model, obey two-phase traffic signals, reserve junctions, change lanes, try to get out of jams, and appear and disappear out of view. Fewer cars and pedestrians are out at night and in the rain.

## Police

Offences (red light, speeding, wrong-way driving, hitting a car or a person) count only if the police see them. The wanted level has up to five stars with up to four patrol cars that drive the road graph. Stay out of sight to lose it; being arrested costs a fine.

## Performance

Techniques: chunk streaming, instancing and lower levels of detail for props and vehicles, one texture-array material for buildings, a time budget for collider creation, graphics presets and optional adaptive resolution.

Measured 2026-12-25 on a Ryzen 5 5600, RTX 4060 8 GB, 16 GB RAM, Chrome 159 (headless, frame limit and vsync off), High preset (the default), 1920x1080: a 5 s sample at each place after 8 s of simulation, with the test build. One computer, not a guarantee.

Average frame rate 88-262 FPS; lowest 1% low 43 FPS (Eminönü).

Method and settings: [docs/PERFORMANCE.md](docs/PERFORMANCE.md).

## Controls

| Key | Action |
|---|---|
| W A S D | Walk / drive |
| Mouse, wheel | Look, camera distance |
| Shift, Alt | Run, walk slowly |
| Space | Jump / handbrake |
| E | Talk, interact |
| F | Enter or leave a car, board a ferry |
| C | Camera mode |
| M | Map |
| Esc | Pause |

All keys, including photo mode: [docs/CONTROLS.md](docs/CONTROLS.md).

## Local installation

Needs Node.js `^20.19`, `^22.13` or `>=24`. Node 22 is recommended (CI uses it); on Node 20 some lint dependencies print engine warnings.

```bash
git clone https://github.com/emnakyz/istanbul-two-sides.git
cd istanbul-two-sides
npm ci
npm run dev
```

The development server runs at `http://127.0.0.1:5173/`.

```bash
npm run build     # type check and production build into dist/
npm run preview   # serves dist/ at http://127.0.0.1:4173/istanbul-two-sides/
```

The build expects to be served below `/istanbul-two-sides/`. For another location set `BASE_PATH` (for example `BASE_PATH=./`). The files must be served over HTTP; opening `index.html` from disk does not work.

## Project structure

```text
src/
  core/        game loop, input, cameras, settings, sound, photo mode, city tour
  world/       city plan, chunk generation, streaming, roads, landmarks, bridges
  rendering/   renderer, sky, water, weather, materials
  physics/     Rapier world and collision groups
  vehicles/    car physics, boarding, parked and driven cars
  characters/  player controller, animation, feet and faces
  ai/          traffic, pedestrians, police, birds, cargo ships
  gameplay/    missions, mission director, saves, ferries
  ui/          menus, HUD, map (Turkish)
assets-src/    sources of the packed city textures, not shipped
public/        models, textures, skies, credits
tests/         unit (Vitest), e2e and smoke (Playwright)
scripts/       asset check, release build check, measurements
docs/          documentation
```

## Testing

```bash
npm test                  # 209 unit tests
npm run assets:validate   # checks shipped models and textures
npm run check:dist        # after a build: no development tools or unwanted files in dist/
npm run test:e2e          # browser tests: installed Chrome, real GPU, Windows
npx playwright install chromium   # once, before the first smoke test: downloads the test browser
npm run test:smoke        # after a build: starts the release build with software WebGL
```

Last local run (2026-12-29): 62 of 62 browser tests and 210 of 210 unit tests passed.

More: [docs/TESTING.md](docs/TESTING.md).

## Roadmap

See [docs/ROADMAP.md](docs/ROADMAP.md). Feedback is welcome in [Issues](https://github.com/emnakyz/istanbul-two-sides/issues).

## Known limitations

- In-game text and dialogue are in Turkish only.
- Phones and tablets are supported experimentally: tested in emulation, not on real devices. No gamepad support.
- WebGL2 is required. The first load downloads about 70 MB.
- Tested with desktop Chrome. Other browsers are not verified.
- The city is compressed and fictionalised.
- Buildings cannot be entered; shop interiors are an effect behind the windows.
- Cats do not move yet.

## Asset credits

The game uses third-party models, characters, textures and skies under their own licences. See [ASSET_CREDITS.md](ASSET_CREDITS.md), [ASSET_LICENSES.md](ASSET_LICENSES.md), [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) and [licenses/](licenses/).

## License

Original source code: [MIT](LICENSE). The name "Istanbul: Two Sides" and its logo are not licensed for reuse ([NOTICE.md](NOTICE.md)). Third-party assets and libraries are **not** covered by it; they keep their own licences, listed under [Asset credits](#asset-credits).

## AI-assisted development

This project was built with Claude Code and specialist AI agents, working under the author's direction and review. A large share of the code, asset processing, tests and documentation was produced with these tools. Please read it as an example of directing AI-assisted development, not as a sample of hand-written code.

## Author

Muhammet Emin Akyüz, [github.com/emnakyz](https://github.com/emnakyz)
