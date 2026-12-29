# Phones and tablets

One program, one city, one save format. A phone gets other controls, another layout of the interface and its own graphics profiles; missions, roads, physics and saves are the same as on a desktop.

**State of testing: everything below was tested in emulation, in desktop Chrome with a phone-sized window and real touch events, on a desktop graphics card. No real phone or tablet has been tested yet.** What only a real device can show is listed at the end.

## Which device gets what

`src/core/device.ts` asks the browser what the device can do; the name of the browser or the phone is never used.

| Question | Used for |
|---|---|
| Is the *main* pointer coarse (a finger)? | Phone or tablet; a laptop with a touch screen has a fine main pointer and stays a desktop |
| Shorter side of the screen below 600 CSS pixels? | Phone, otherwise tablet |
| Memory, processor threads, largest texture | First profile |
| WebGL2, drawing into half-float textures | Without WebGL2 the start page explains itself; without the second it warns first |

Controls and quality are separate decisions: a touched laptop shows touch buttons but keeps its desktop graphics.

## Profiles

| Profile | Resolution (of 1.5 px per CSS px) | Shadows | AO | Bloom | AA | View distance | Textures | People / traffic |
|---|---|---|---|---|---|---|---|---|
| MOBILE_LOW `m-dusuk` | 0.6 | light, 70 m | – | – | – | 220 m | half | 6 / 6 |
| MOBILE_MEDIUM `m-orta` | 0.75 | light, 70 m | – | – | SMAA | 280 m | half | 9 / 8 |
| MOBILE_HIGH `m-yuksek` | 0.9 | medium | – | yes | SMAA | 380 m | half | 12 / 11 |
| MOBILE_ULTRA `m-ultra` | 1.1 | medium | yes | yes | SMAA | 500 m | full | 16 / 13 |
| TABLET_BALANCED `t-denge` | 0.7 | light, 70 m | – | yes | SMAA | 320 m | half | 10 / 9 |
| TABLET_HIGH `t-yuksek` | 0.9 | medium | yes | yes | SMAA | 480 m | half | 14 / 12 |

The four desktop presets are untouched; `tests/unit/mobile.test.ts` holds their literal values.

The first start picks a profile carefully (never `m-ultra`). While the game is played, a governor looks at the median frame time of four seconds: two slow windows lower the resolution by a tenth, after three such steps the next lower profile follows. Going up needs 20 seconds of clear reserve for a step of the resolution and a minute for a profile, a profile that was too much is not tried again, and a step that did not help is taken back, because then the picture is not the cause (a phone that saves power shows 30 frames whatever it draws). Choosing a profile by hand switches the governor off.

## Memory

Given to the graphics card at the start in Pendik, counted from the calls of the running game in desktop Chrome:

| Profile | Textures | Geometry | Draw calls | Triangles |
|---|---|---|---|---|
| `m-dusuk` | 550 MB (1086 before) | 85 MB | 447 | 2.3 M |
| `m-yuksek` | 589 MB (1126 before) | 96 MB | 478 | 2.5 M |
| `t-yuksek` | 650 MB (1186 before) | 99 MB | 470 | 2.6 M |
| desktop High, unchanged | 1663 MB | 106 MB | 381 | 2.4 M |

On phones and tablets the pictures inside the models are halved while loading (`asset.halfModels`); the setting for half textures had never reached them. The largest pieces left are the sign atlas (85 MB), the city surfaces (66 MB) and the shop interiors (59 MB). The number of triangles is hardly lower than on a desktop; whether a simple phone draws them 28 times a second is not known.

## Controls and screen

`src/ui/touch.ts` draws the buttons and turns fingers into keys of the existing `Input`, some of them pressed only partly (`Input.analog`), so the game rules do not know the difference. `src/core/touchMath.ts` holds the maths of stick, pedals and wheel. Every finger is followed by its own pointer id. All styles for touch stand under `html.touch` in `src/ui/style.css`; a desktop never sees them. The controls are listed in [CONTROLS.md](CONTROLS.md#touch).

The layout was looked at in 360x800, 390x844, 800x360, 844x390, 932x430 with a notch, 768x1024 and 1024x768, also with the longest texts of the game at once; no button is smaller than 44 px and no text smaller than 12 px. A phone held upright shows the menus and asks to be turned for the game itself; a tablet plays either way.

## Limits of phone graphics chips

Shares of devices as published by [web3dsurvey.com](https://web3dsurvey.com/webgl2) (read on 29 December 2026):

| | Android | iOS | Consequence |
|---|---|---|---|
| At least 512 vertex uniform vectors | 59 % (the others: 256) | 100 % (1024) | The tables of the city shader moved from uniforms to a small float texture |
| At least 1024 fragment uniform vectors | 58 % (the others: 256) | 100 % | Largest program: 169 vectors for both stages together (measured in the running game) |
| At least 16 varying vectors | 93 % (the others: 15) | 100 % | Largest program (the city): 13, so 15 are enough |
| `EXT_color_buffer_float` | 99.9 % | 100 % | Needed for the light above white |
| `OES_texture_float_linear` | 77 % | 58 % | Not used: filtered pictures are half float |
| ASTC textures | 99.5 % | 99.8 % | Not used yet; see below |

## Leaving and coming back

- In the background nothing is simulated, the sound is suspended and the game is saved. The sound comes back with the next tap, click or key that continues the game.
- Lost focus, a cancelled touch or a turned phone lets go of all buttons.
- **Lost graphics context.** Phones take the graphics memory away from pages in the background. Most of the city exists only there, so it cannot be repaired in place: the game saves, says so, and one button starts the page again right inside the saved game. If the quality was chosen automatically, it comes back one profile lower.

## Installing

`public/manifest.webmanifest` lets a phone put the game on the home screen, where it opens without browser bars. On the iPhone this is the only way to a full screen, because Safari does not offer it to pages there.

There is no service worker. It would make the second start independent of the network, but a mistake in it can keep players on an old version for a long time. It makes sense once files that never change (textures, models) carry a hash in their name: then it may keep exactly those, with an upper limit in size, while the page itself always comes from the network first and an old cache is deleted when a new version starts. Until then the normal browser cache does the same job without that risk.

## Not done yet

- Compressed textures (KTX2: ASTC, ETC2) would cut the texture memory of phones to about a quarter; profiles use half-size textures instead.
- Fewer triangles for phones: the lowest profile still draws about 2.3 million, which a simple phone may not manage at 30 frames per second.
- The first download is the same as on a desktop, about 76 MB uncompressed. Where the browser reports mobile data or a data saver, the start page asks first.
- The city tour (F9), tilting in photo mode and the performance figures (F3) have no touch button.

## What only a real device can show

Frame rate, heat and battery; whether the tab survives an hour (memory); start time on a mobile network; the feel of stick, wheel and swipe; notch and gesture bar with real fingers; sound after a call or a locked screen; full screen and orientation lock on Android; the home-screen version on iOS; Samsung Internet, Firefox for Android and Safari in general.
