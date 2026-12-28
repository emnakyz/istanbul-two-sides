# Architecture

A static single-page application: TypeScript, Three.js, Rapier (WebAssembly, `@dimforge/rapier3d-compat`), built with Vite. There is no game server.

## Entry points

| File | Role |
|---|---|
| `src/boot.ts` | asks the device what it can do (`core/device.ts`) before anything large is downloaded, then imports `main.ts` |
| `src/main.ts` | wires the game, the mission director and the interface; global keys; HUD data |
| `src/core/Game.ts` | owns every system, the fixed-step loop and the high-level state |

## Modules

| Directory | Contents |
|---|---|
| `core/` | game loop, input, device capabilities and quality profiles, touch maths, camera rig, settings, synthesised sound, photo mode, cinematic tour |
| `world/` | city plan (`plan.ts`, `plan/`), chunk generator and worker, streaming, roads, bridges, buildings, landmarks, street furniture |
| `rendering/` | renderer and post-processing, cascaded shadows, sky, water, weather, materials |
| `physics/` | Rapier world, collision groups, queries |
| `vehicles/` | vehicle physics, model library, parked and simulated cars, getting in and out |
| `characters/` | player controller, animation blending, leg IK, faces |
| `ai/` | lane graph, signals, traffic, pedestrians, police, birds, pigeons, street cats, cargo ships |
| `gameplay/` | missions as data, mission director, saves, ferries, the tram of İstiklal (`streetTram.ts`) |
| `ui/` | menus, HUD, map and minimap, touch controls (all text in Turkish); see [MOBILE_SUPPORT.md](MOBILE_SUPPORT.md) |
| `assets/` | central loader for models, textures and skies |

Mission rules (`gameplay/missions.ts`), wanted-level rules (`ai/wanted.ts`) and traffic rules (`ai/rules.ts`) are kept free of rendering code so they can be unit-tested.

## Conventions

- 1 unit = 1 m. Y up, +X east, +Z south. Sea level is y = 0.
- Entities face +Z in local space; yaw `t` means forward = `(sin t, 0, cos t)`.
- `heightAt(x, z)` in `world/plan.ts` is the analytic ground height. Kerbs are 0.14 m above it.
- Physics runs at a fixed step of 1/60 s.

## Game lifecycle

```mermaid
stateDiagram-v2
    [*] --> loading
    loading --> menu
    menu --> playing: new game or continue
    playing --> paused: Esc, pointer lock lost, tab hidden
    paused --> playing: resume
    paused --> menu: main menu (saves)
    playing --> map: M
    paused --> map
    map --> playing: close
    playing --> photo: F8
    photo --> playing: F8 or Esc
    menu --> cinema: F9
    playing --> cinema: F9
    cinema --> menu: tour ends
    cinema --> playing: tour ends
```

Loading prepares sky and textures, builds the city around the start point, loads vehicles and characters, and compiles shaders before the menu appears.

## World streaming

The plan in `world/plan.ts` describes roads, coast, ground heights, areas and landmarks. Geometry is not stored; it is generated from the plan with fixed seeds, so a chunk always looks the same.

```mermaid
sequenceDiagram
    participant G as Game
    participant S as CityStream
    participant W as Generator workers
    participant P as Physics
    G->>S: update(position, position in about 2 s)
    S->>W: base job for missing chunks, nearest first
    W-->>S: geometry buffers, collision meshes, boxes, props
    S->>S: add meshes, cut the chunk out of the far-city mesh
    S->>W: near job for chunks close to the player
    W-->>S: detail geometry
    S->>P: add colliders, about 2.5 ms per frame
    G->>S: ready(x, z)
    S-->>G: false holds the simulation
    S->>P: remove colliders of distant chunks
    S->>S: dispose meshes of far chunks
```

A street without car lanes (`lanes: 0` in the plan, such as İstiklal Avenue) has no kerbs, traffic or parking; people and the red tram use it. A street with a `deck` profile runs on stilts (`viaduct.ts`), a suspension bridge is described as data (`bridge.ts`); cars on them and on the street below ignore each other. A road with `tube` is covered between two distances (`tunnel.ts`, `tunnelView.ts`); `RoadNetwork.tunnelAt` tells what is in it, and code that ignores height must ask `buried()`.

Chunks are 128 x 128 m. Base geometry is loaded within 420 m, detail within 100 m and colliders within 96 m. There are up to three workers. `Game.placePlayer` waits for the city, so callers must `await` it.

## Physics and render synchronisation

```mermaid
flowchart TD
    F[Animation frame] --> I[Read input]
    I --> ST[Stream the city around the player]
    ST --> R{Chunk ready?}
    R -->|no| PR
    R -->|yes| A[Add frame time to accumulator]
    A --> L{At least 1/60 s, at most 6 steps}
    L -->|yes| FX[Fixed step: player and cars, traffic, pedestrians, ferries, Rapier step, car state, police]
    FX --> L
    L -->|no| PR[Present: interpolate by leftover time, animate, move camera, update world, render]
    PR --> M[Mission director and HUD]
```

Vehicles and the player keep the previous and current physics pose; drawing interpolates between them. If a frame would need more than six steps, the remaining time is dropped.

## Mission system

A mission is data: start point, requirements, car, actors and a list of steps. Step kinds are `talk`, `enter`, `reach`, `ferry`, `tram`, `park`, `pickup`, `dropoff` and `use`. `MissionRunner` advances them from plain facts about the player; `Director` stages actors, markers, dialogue, money and saving.

```mermaid
stateDiagram-v2
    [*] --> idle
    idle --> running: start at the marker (requirements met)
    running --> running: step condition met
    running --> idle: last step, reward paid and saved
    running --> failed: time out, car wrecked or abandoned
    failed --> running: retry from the first step
    failed --> idle: quit
    running --> idle: quit
```

## Saves and settings

Both are stored in the browser's `localStorage`. A save is versioned, checked field by field on load and import, and has one rolling backup. The storage keys keep the project's earlier internal name so existing saves stay valid. The wanted level is not saved.

## Build and delivery

- Vite builds into `dist/` with base path `/istanbul-two-sides/` (override with `BASE_PATH`).
- Builds get a Content-Security-Policy that allows same-origin content only.
- The inspection handle `window.dbg` and the F4 collision view exist only in the development server and the browser-test build (`--mode e2e`).

```mermaid
flowchart LR
    T[Push to main or pull request] --> V[CI verify: typecheck, lint, unit tests, asset check, build, dist check]
    V --> SM[CI smoke: start the release build]
    T --> CQ[CodeQL analysis, also weekly]
    T -.pull request only.-> DR[Dependency review]
    SM -->|CI succeeded on a push to main| D[Deploy workflow]
    V -.build artifact.-> D
    D --> GP[GitHub Pages]
```

`deploy.yml` does not build: it publishes the artifact that CI verified.

## City plan data

The files in `world/plan/` are the source of the map in this repository. Some were originally produced by helper tools that are not part of it, so change the data files directly.
