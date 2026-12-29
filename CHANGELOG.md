# Changelog

## [2.5.0-beta.1] - 2026-12-29

Playable on phones and tablets.

### Added

- **Touch controls**: a stick that appears under the thumb, swiping to look, buttons to run, jump and interact; in the car a pedal for gas and brake and a choice of arrows, wheel or stick for steering. Several fingers work at once. Size, visibility, sensitivity and place of the buttons can be changed, also for the left hand.
- The interface fits phones and tablets, with room for the notch. A phone is played sideways, a tablet either way.
- Six graphics profiles for phones and tablets, chosen by what the device can do and corrected while playing.
- Leaving the page saves the game and silences it. If the browser takes the graphics memory away, the game saves and starts again where it was.
- The game can be put on the home screen of a phone.

### Changed

- The tables of the city shader are read from a small texture. 41 % of Android devices could not have drawn the city before; the picture on a desktop is the same.
- The sound now also stops on a desktop while the page is hidden.

### Fixed

- **R** no longer puts the car into another car that stands in the lane, where both were stuck for good. It takes the nearest free place on the road.

The desktop graphics presets are unchanged.

## [2.4.0-beta.1] - 2026-12-29

A road tunnel under the Bosphorus.

### Added

- **Boğaz Tüneli**, a road tunnel of its own design, really driven without a loading screen: 1.6 km from the shore road below Sultanahmet to Kadıköy, two tubes with two lanes each, up to 22 m below the water. Light bands, emergency niches, jet fans, lane signals and reflectors; the eye adapts to the light, sounds echo and the city falls silent.
- Traffic and patrol cars use the tunnel. The map shows it dashed, and the route guidance takes it by car.
- A new stretch of shore road with a promenade below the old city (Cankurtaran).
- Mission 16 "Denizin Altında".

### Fixed

- A car no longer rolls on and over the player when a mission is started again at speed.

## [2.3.0-beta.1] - 2026-12-28

A second bridge over the Bosphorus.

### Added

- **Kuzey Köprüsü**, a suspension bridge of its own design between Maslak and Kavacık: 985 m long, white towers with a pointed arch, upright twin hangers, warm white light, two lanes and an emergency lane in each direction. Traffic and patrol cars use it, cargo ships pass below.
- **Motorways on both shores** that join it with the first bridge to a ring.
- **The Asian shore north of Beylerbeyi**: a shore road past painted waterside houses to the quay of Göksu with a small harbour and a fortress ruin, and up to Kavacık.
- Mission 15 "İkinci Köprü".
- **Street cats** in five coats. They sit, wash, stroll along walls, come to a player who stands still and rub along his legs, and run from cars.
- Pedestrians stop to look into shop windows, and some walk in groups of three.

### Changed

- The older districts run 4 to 6 % faster than in 2.2.0.

### Fixed

- Traffic gives way to the player where he has the right of way. Before, cars turned or pulled out in front of him.
- At the motorway forks of Levent and Maslak the raised strip ran on through the junction and cars hit it.
- Behind Kadıköy and Maltepe the distance showed sea where there is land.

## [2.2.1-beta.1] - 2026-12-28

### Fixed

- After some starts the flags showed a road sign and other signs were mixed up, because their picture reached the graphics card upside down.

## [2.2.0-beta.1] - 2026-12-27

Levent and Maslak, the business district.

### Added

- **Levent and Maslak**: Büyükdere Avenue between sixteen glass and stone towers of their own design, plazas, a shopping centre, metro entrances and a quarter of small houses in gardens. The towers stand in the skyline of the whole city.
- **Şişli**: Halaskargazi Avenue joins Taksim and Levent. Barbaros Boulevard and the road of the Bosphorus bridge lead there too.
- **An elevated road** from the bridge to Maslak that can be driven both ways.
- Mission 14 "Levent’e Yetiş".
- More people in suits among the office towers.

### Changed

- Cars and patrols tell apart whether they are on an elevated road or on the street below it.

## [2.1.1-beta.1] - 2026-12-27

### Fixed

- Inside the red tram the view could end up in a wall. The game now looks through the player's eyes, turns with the car and starts with a look along the saloon.
- A picture of a shop interior that is lost on the way is asked for again instead of leaving all shop windows empty.

## [2.1.0-beta.1] - 2026-12-27

Taksim Square and İstiklal Avenue.

### Added

- **Taksim Square** with the Republic Monument, opera house, mosque, Maksem, Gezi Park, metro and funicular entrances, taxi rank and bus stops.
- **İstiklal Avenue**, a pedestrian street from Tünel over Galatasaray to the square: historic fronts, side lanes with cafés, shops along the whole ground floor, lanterns on cables. On foot from the Galata Tower without a break; by car up İnönü and Sıraselviler to the edge of the square.
- **The nostalgic red tram** between Tünel and Taksim. It rings and stops for people, opens its doors at the stops, carries passengers and takes the player along.
- Missions 12 "Taksim’de Buluşma" and 13 "Kırmızı Tramvay".

### Changed

- Shop windows everywhere show rendered rooms with depth that match the shop sign, instead of drawings.
- Two hydrants and bollards in which cars got wedged are gone.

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
