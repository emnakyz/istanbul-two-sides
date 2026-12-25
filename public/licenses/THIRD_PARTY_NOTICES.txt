# Third-party notices

Software contained in the web build. Full texts are the files named in the last column; the web build serves them in the same folder as this notice (`licenses/`). Game assets: [ASSET_LICENSES.md](ASSET_LICENSES.md) and [ASSET_CREDITS.md](ASSET_CREDITS.md). Checked on 2026-12-25.

## Runtime libraries

| Library | Version | Licence | Copyright | Source | Text |
|---|---|---|---|---|---|
| three | 0.187.0 | MIT | Copyright © 2010-2026 three.js authors | <https://github.com/mrdoob/three.js> | `licenses/three-MIT.txt` |
| postprocessing | 6.39.6 | Zlib | Copyright © 2015 Raoul van Rüschen | <https://github.com/pmndrs/postprocessing> | `licenses/postprocessing-Zlib.txt` |
| n8ao | 2.1.2 | CC0 1.0 | none (rights waived) | <https://github.com/N8python/n8ao> | `licenses/n8ao-CC0-1.0.txt` |
| @dimforge/rapier3d-compat | 0.21.0 | Apache-2.0 | Copyright 2020 Dimforge EURL | <https://github.com/dimforge/rapier> | `licenses/rapier-Apache-2.0.txt` |

The libraries are used unmodified, apart from bundling and minification.

## Components inside these libraries

| Component | Contained in | Licence | Copyright | Text |
|---|---|---|---|---|
| meshoptimizer decoder (JavaScript and WebAssembly) | three (`examples/jsm/libs`) | MIT | Copyright (c) 2016-2026 Arseny Kapoulkine | `licenses/meshoptimizer-MIT.txt` |
| earcut 3.0.2 | three (polygon triangulation) | ISC | Mapbox | `licenses/earcut-ISC.txt` |
| three-csm (origin of the cascaded shadow maps add-on) | three (`examples/jsm/csm`) | MIT | Copyright (c) 2019 vtHawk | `licenses/three-csm-MIT.txt` |
| SMAA (algorithm, shaders and lookup data) | postprocessing | MIT | Copyright (C) 2013 Jorge Jimenez, Jose I. Echevarria, Belen Masia, Fernando Navarro, Diego Gutierrez | `licenses/SMAA-MIT.txt` (e-mail addresses left out) |
| parry3d 0.31.1, nalgebra 0.35.0 | Rapier WebAssembly | Apache-2.0 | Dimforge and contributors | `licenses/rapier-Apache-2.0.txt` |
| dlmalloc 0.2.13, ena 0.14.4, glam 0.33.10, glamx 0.3.1, hashbrown 0.17.1, js-sys 0.3.106, once_cell 1.21.4, smallvec 1.16.2, wasm-bindgen 0.2.129, web-time 1.1.0, Rust standard library | Rapier WebAssembly | MIT or Apache-2.0; used here under Apache-2.0 | their authors | `licenses/rapier-Apache-2.0.txt` |

The Rust crates are those named inside the compiled WebAssembly file. The upstream package publishes no complete list, so smaller crates may be missing.

## Characters and animation

The characters and most animation clips come from the Microsoft Rocketbox Avatar Library, MIT licence, Copyright (c) 2020 Microsoft, modified: `licenses/Microsoft-Rocketbox-MIT.txt`. The 3D models under CC BY 4.0 (`licenses/CC-BY-4.0.txt`) and the CC0 assets (`licenses/CC0-1.0.txt`) are listed in `ASSET_CREDITS`.

## Development tools

Vite, Vitest, Playwright, TypeScript, ESLint and glTF Transform are used for development and testing. They are installed from npm under their own licences and are not part of this repository.
