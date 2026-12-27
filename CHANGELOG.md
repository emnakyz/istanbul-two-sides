# Changelog

## [2.0.2-beta.1] - 2026-12-27

Stability and bug fixes.

### Fixed

- Feet no longer slide when the character stops: the standing foot stays where it is and the other one steps beside it.
- After stopping on a slope the character no longer creeps downhill.
- A mission no longer fails the moment it asks the player to return to a car that is far away.
- The subtitle of the mission banner is readable on bright backgrounds.
- The two cargo ships no longer look identical: different hull paint and container load.
- Traffic jams that never ended: a car that cannot finish a lane change stays in its lane, blocked cars keep trying to make room, and a car abandoned in a driving lane is towed once nobody sees it.
- Drivers honk at somebody who stands in front of their car instead of waiting silently.

### Changed

- Higher frame rate, above all in dense districts: shadow maps skip what they cannot show, and models are prepared while loading instead of at first sight (was a stutter of up to 0.1 s).
- The minimap no longer causes a slow frame every 90 m.
- Builds are 25 MB smaller: source textures moved to `assets-src/`, unused props removed.

### Added

- The game version is shown in the main menu and on the About screen (with the commit in the published build).

### Tests

- The browser test driver walks round waiting cars and puts a stuck car back on the road with R, as a player would. It used to lean on them for ever, which made missions 8 and 11 fail now and then.

## [2.0.1-beta.1] - 2026-12-25

First public release. Earlier versions were developed privately.

- Open world on both sides of the Bosphorus, with road bridges and two ferry lines.
- Eleven story missions (in Turkish).
- Driving, traffic, pedestrians, tram and police.
- Cargo ships on the Bosphorus, fish-and-bread boat and chestnut carts, cats, pruned street trees.
- Map, photo mode, city tour, browser saves with export and import.
- Public title: ISTANBUL: TWO SIDES.

Known limitations are listed in the [README](README.md#known-limitations).
