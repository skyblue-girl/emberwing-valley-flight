# Emberwing Valley

[![make.fun bounty](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/skyblue-girl/emberwing-valley-flight/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/skyblue-girl/emberwing-valley-flight/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)

![Emberwing threading the Lantern Town ring over patchwork fields at golden hour, instruments lit](screenshots/2-ring.jpg)

A **golden-hour flight** in a little ember-orange taildragger. Thread
**eight glowing rings** — Meadow Gate, Wheat Turn, Lantern Town, Pine
Shelf, River Bend, Baylight, Ember Climb and Final Approach — over a
river valley of patchwork fields, a coastal bay, pine shelves and a town
whose windows light as dusk falls. Then bring her home: line up on
**Runway 36**, mind the PAPI lights, and grease the landing for the
grade.

Everything is procedural: the terrain, the aeroplane, the cockpit and
every instrument are painted on canvas, and every sound — the puttering
piston engine, slipstream wind, ring chimes, stall buzzer, landing thump
— is synthesized with WebAudio. No image, font or audio assets, no
network requests; `game/index.html` plays offline.

## The flight

- **Chase and cockpit views** (`C`): watch the nav lights blink from
  behind the wing, or sit behind a leather-topped panel of lit dials —
  airspeed, attitude, altimeter, throttle and vertical speed.
- **A real little flight model:** the aeroplane turns because it banks,
  climbs on pitch and power, stalls below about 56 knots (buzzer, nose
  drop and all), and rides evening thermals that nudge the wings.
- **Instruments that matter:** heading tape with a green bug for the next
  ring, guide arrow, valley chart with your course, stall / low /
  overspeed warnings, and a heading, altitude and speed readout on the
  HUD at all times.
- **A landing to earn:** threshold piano keys, sequenced approach
  flashers, edge lights, PAPI two-white-two-red. Score pays for ring
  accuracy, a soft touchdown on the centreline at a calm speed, and a
  swift clock — grades from C up to S, with a logbook best kept locally.
- Title, help, pause, win and crash screens; the title flies a demo
  circuit over the valley while you decide.

## Controls

- **Bank & turn:** `←` `→` or `A` / `D` · **Pitch:** `↑` `↓` or `I` / `K`
- **Throttle:** `W` / `S`, `Shift` full power, `Space` chop it
- **Mouse:** drag to steer, scroll wheel for throttle, click buttons
- **Views & screens:** `C` cockpit/chase, `P` pause, `H` help, `M` mute,
  `R` restart, `Enter` start / fly again

## Run it

Open `game/index.html` in a desktop browser — that's all. To hand the
entry in the make.fun way:

```sh
MAKEFUN_OUTPUT_DIR=/tmp/emberwing-out node main.ts
```

`main.ts` (Node 22, standard library only) copies `game/` and
`screenshots/` beside itself into the output directory and writes
`dossier.json` with the vendored `vendor/makefun-game.ts`.

## Source layout

- `game/src/world.js` — the valley: fields, river, bay, town, pines,
  peaks, clouds, roads, rings and Runway 36
- `game/src/render.js` — perspective painter: sky, terrain, runway
  lights, rings, the aeroplane and the cockpit frame
- `game/src/hud.js` — heading tape, dials, attitude ball, throttle,
  valley chart, score strip, warnings
- `game/src/audio.js` — synthesized engine, wind, chimes and thumps
- `game/src/main.js` — flight model, mission, input, screens, staging

MIT licensed; see `LICENSE`.
