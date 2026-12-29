# Performance

Frame rate depends strongly on the graphics card, screen resolution and preset. The figures below are from one computer and are not a guarantee.

## Measurements

Measured 2026-12-25 on a Ryzen 5 5600, RTX 4060 8 GB, 16 GB RAM, Chrome 159 (headless, frame limit and vsync off), High preset (the default), 1920x1080: a 5 s sample at each place after 8 s of simulation, with the test build. One computer, not a guarantee.

| Place | Average FPS | 1% low |
|---|---|---|
| Pendik seafront | 136 | 104 |
| Pendik centre | 119 | 89 |
| Kadıköy square | 133 | 94 |
| Üsküdar sahil | 140 | 103 |
| Bridge | 210 | 150 |
| Ortaköy | 262 | 123 |
| Beşiktaş caddesi | 151 | 100 |
| Karaköy | 150 | 86 |
| Galata | 141 | 103 |
| Galata Bridge | 146 | 108 |
| Eminönü | 88 | 43 |
| Sultanahmet | 142 | 95 |
| Galata, night | 140 | 100 |
| Beşiktaş, rain | 188 | 99 |
| Kadıköy, night rain | 179 | 97 |

The table was measured with version 2.0.1. Version 2.0.2 draws the same places faster. Both versions compared on 2026-12-27, alternating in one browser on the same computer while it was also doing other work (so the absolute numbers are lower than above):

| Place | Average FPS 2.0.1 | Average FPS 2.0.2 | Draw calls |
|---|---|---|---|
| Eminönü | 115 | 136 | 552 to 472 |
| Pendik centre | 99 | 120 | 676 to 548 |
| Beşiktaş caddesi | 97 | 110 | 426 to 383 |
| Karaköy | 138 | 150 | 569 to 509 |

Version 2.1.0, measured on 2026-12-27 on the same computer in the same way (High, 1920x1080, frame limit off):

| Place | Average FPS | 1% low | Draw calls | Triangles |
|---|---|---|---|---|
| İstiklal Avenue | 154 | 71 | 615 | 4.8 M |
| İstiklal Avenue, night | 139 | 56 | 540 | 4.3 M |
| Taksim Square | 186 | 66 | 301 | 2.4 M |
| İnönü Caddesi (heaviest new view) | 128 | 60 | 493 | 3.8 M |
| Eminönü | 179 | 77 | 382 | 2.4 M |
| Pendik centre | 166 | 85 | 439 | 2.9 M |
| Beşiktaş caddesi | 210 | 146 | 523 | 2.7 M |

A 31 minute drive through eleven districts with Taksim ran without errors, with a steady 79 to 84 MB of script memory. The rendered shop rooms take about 250 MB of graphics memory, 62 MB with half textures.

Version 2.2.0, measured on 2026-12-27 in the same way, but while the computer was in use, so the numbers are not comparable with the table above:

| Place | Average FPS | 1% low | Draw calls | Triangles |
|---|---|---|---|---|
| Levent | 147 | 102 | 464 | 2.8 M |
| Levent, night | 159 | 102 | 446 | 3.0 M |
| Maslak | 171 | 121 | 437 | 2.5 M |
| Elevated road | 173 | 121 | 449 | 3.1 M |
| Şişli | 162 | 100 | 534 | 3.5 M |
| Taksim Square | 157 | 110 | 467 | 3.2 M |

Both versions compared at the same time, alternating, two runs each (average FPS). The new version is 4 to 8 % slower in the older districts:

| Place | 2.1.1 | 2.2.0 |
|---|---|---|
| Pendik centre | 130 | 125 |
| Beşiktaş caddesi | 138 | 130 |
| Eminönü | 145 | 135 |
| Beşiktaş, rain | 166 | 153 |

A 31 minute drive from Pendik over Taksim, Levent and Maslak to Sultanahmet, limited to 30 FPS, ran without errors, with a steady 84 to 89 MB of script memory.

Version 2.3.0, measured on 2026-12-28 in the same way on an idle computer:

| Place | Average FPS | 1% low | Draw calls | Triangles |
|---|---|---|---|---|
| Northern bridge | 288 | 150 | 277 | 1.1 M |
| Kavacık junction | 222 | 101 | 436 | 3.5 M |
| Quay of Göksu | 247 | 166 | 294 | 1.3 M |
| Levent | 186 | 94 | 478 | 3.3 M |
| Taksim Square | 171 | 111 | 340 | 2.4 M |

Compared with 2.2.0, alternating, three runs each (average FPS). The simpler far view of the city makes up for what 2.2.0 had lost in the older districts:

| Place | 2.2.0 | 2.3.0 |
|---|---|---|
| Pendik centre | 136 | 144 |
| Beşiktaş caddesi | 161 | 167 |
| Eminönü | 144 | 152 |
| Beşiktaş, rain | 177 | 184 |

A 31 minute drive through thirteen districts and over both Bosphorus bridges, limited to 30 FPS, ran without errors, with 88 to 95 MB of script memory.

Version 2.4.0, measured on 2026-12-28 in the same way on an idle computer:

| Place | Average FPS | 1% low | Draw calls | Triangles |
|---|---|---|---|---|
| Tunnel, inside | 587 | 390 | 60 | 0.03 M |
| Tunnel, way in at Sultanahmet | 143 | 101 | 525 | 3.1 M |
| Northern bridge | 248 | 154 | 362 | 1.3 M |
| Levent | 168 | 116 | 448 | 2.9 M |
| Taksim Square | 153 | 113 | 490 | 3.8 M |

Compared with 2.3.0, alternating, three runs each (average FPS). The differences are within the spread of the single runs:

| Place | 2.3.0 | 2.4.0 |
|---|---|---|
| Pendik centre | 132 | 132 |
| Beşiktaş caddesi | 146 | 139 |
| Eminönü | 141 | 147 |
| Beşiktaş, rain | 163 | 163 |

A 31 minute drive through thirteen districts and over both Bosphorus bridges, limited to 30 FPS, ran without errors, with 91 to 97 MB of script memory. It did not reach the tunnel; five separate drives through it, one after the other, kept 93 to 97 MB and ran without errors. For about three minutes in Levent it fell to 7 to 18 FPS while other programs (a compiler and virtual machines) were starting on the computer; the drives of 2.2.0 and 2.3.0 passed the same streets at a steady 27 FPS.

Version 2.5.0 (phones and tablets) against 2.4.0 on the desktop, measured on 2026-12-29, alternating, three runs each (average FPS, High, 1920x1080). The city shader reads its tables from a texture now; no difference beyond the spread of the runs. Frame rates of real phones are not known; see [MOBILE_SUPPORT.md](MOBILE_SUPPORT.md).

| Place | 2.4.0 | 2.5.0 |
|---|---|---|
| Pendik centre | 120 | 123 |
| Beşiktaş caddesi | 145 | 147 |
| Eminönü | 143 | 140 |
| Beşiktaş, rain | 153 | 152 |

A 31 minute drive through thirteen districts and over both bridges, limited to 30 FPS, ran without errors, with 90 to 96 MB of script memory.

First load on the same computer (release build served locally): about 67 MB transferred and 12 s until playable; about 19 s at a simulated 50 Mbit/s.

## How to measure

`scripts/perf.mjs` drives an installed Chrome with the real GPU, visits a list of places (including night and rain) and records frame times, draw calls, triangles and memory. It needs the test build, because it uses the inspection handle.

```bash
npx vite build --mode e2e --outDir dist-e2e
npx vite preview --port 4174 --outDir dist-e2e
# in a second terminal
node scripts/perf.mjs yuksek 1920x1080
```

The result is written to `reports/`. Run nothing else on the graphics card at the same time. The frame limit is switched off, so a normal window shows at most the monitor's refresh rate.

`scripts/soak.mjs [minutes]` runs a longer stability drive against the same server and samples resources.

## In the game

F3 shows frame rate, frame time, draw calls, triangles, memory objects, traffic, pedestrians, chunks, physics bodies and the GPU name.

## Graphics presets

| Preset (in game) | Low (Düşük) | Medium (Orta) | High (Yüksek, default) | Ultra |
|---|---|---|---|---|
| Resolution scale | 70 % | 85 % | 100 % | 100 % |
| Shadow level | 1 | 1 | 2 | 3 |
| Ambient occlusion, bloom | off | on | on | on |
| Anti-aliasing | off | SMAA | SMAA | MSAA |
| Draw distance | 260 m | 420 m | 700 m | 1000 m |
| Textures | half | full | full | full |
| Pedestrians / traffic | 8 / 8 | 12 / 11 | 18 / 15 | 22 / 18 |

Each value can be changed separately ("Özel", custom). The optional adaptive setting lowers the resolution, down to 60 %, when the frame rate drops. If the game runs slowly, choose a lower preset and check that hardware acceleration is on in the browser.

## Techniques

- City chunks generated in Web Workers and passed back without copying.
- One coarse mesh for the parts of the city that are not loaded.
- One material with texture layers for all buildings; instancing for props.
- Lower levels of detail for vehicles, trees and boats.
- Shadow casters culled for each shadow cascade, with depth materials of their own.
- Collider creation limited to a few milliseconds per frame.
- Shaders compiled behind the loading screen.
- Foot IK and faces only for characters near the player.
