# Open Roads

A top-down 2D open-world driving game that runs in the browser. The map never ends: it is generated as you drive, with a downtown, suburbs, farms, forests, deserts, snowy areas, and lakes and rivers with bridges.

## Features

- Arcade driving with handbrake drifts, nitro, ramps and jumps, boost pads, speed traps and car damage
- AI traffic that keeps to its lanes, stops at traffic lights and honks
- Day and night cycle with headlights, streetlights and lit windows, plus rain and snow
- Street sprint and rush delivery missions with a GPS route
- Minimap, and a world map where you can click to set a waypoint
- Garage with five cars to unlock with coins, each in several colours
- Engine and effect sounds made in the browser (Web Audio), no sound files
- Progress saved in the browser; on-screen buttons on phones and gamepad support

## Controls

| Key | Action |
| --- | --- |
| W A S D / arrow keys | Drive |
| Space | Handbrake drift |
| Shift | Nitro |
| M | World map |
| G | Garage |
| R | Reset car |
| H | Horn |
| C | Camera |
| Esc | Pause |

## Run it

No build step and no dependencies. Open `index.html` in a browser, or serve the folder:

```
python -m http.server 8765
```

then go to http://localhost:8765.

## Code layout

Plain JavaScript files loaded in order by `index.html`:

| File | What it does |
| --- | --- |
| `js/util.js` | Maths, noise and colour helpers |
| `js/sprites.js` | Car, tree and light sprites drawn in code |
| `js/world.js` | World generation: roads, blocks, biomes, water, districts |
| `js/render.js` | Ground, roads, buildings, shadows and lights |
| `js/fx.js` | Particles and skid marks |
| `js/car.js` | Car specs, physics and collisions |
| `js/traffic.js` | AI traffic and traffic lights |
| `js/audio.js` | Engine and sound effects |
| `js/missions.js` | Missions and GPS routing |
| `js/hud.js` | Speedometer, minimap, world map and garage |
| `js/input.js` | Keyboard, touch and gamepad |
| `js/main.js` | Game loop, camera, weather, saving |
