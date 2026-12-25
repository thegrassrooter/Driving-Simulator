# Driving Simulator

A browser based island driving experience by **grassrooter Studios & Eminh**, built with Three.js, TypeScript and Vite.

## Run locally

Requires Node.js 22.12+.

```sh
npm ci
npm run dev
```

Open the URL printed by Vite. For a production build, run `npm run build`; use `npm run preview` to serve the resulting `dist/` locally.

## Driving

| Input | Action |
| --- | --- |
| W / ↑ | Accelerate |
| S / ↓ | Brake; hold at rest to reverse |
| A D / ← → | Steer |
| Space | Handbrake |
| Shift | Sport mode |
| V | Toggle chase / cockpit camera |
| Z / X / C | Left indicator / hazard lights (both indicators blink) / right indicator; press again to turn off |
| L | Headlights |
| P | Exit or enter the parked car |
| M | Open island atlas and mark a destination |
| R | Reset to the nearest road |
| Esc | Pause / resume |
| Mouse drag | Orbit or look around |

The original island connects downtown, a port, coastal town, mountain roads and a perimeter highway. Park near a landmark and press P to exit and explore on foot with WASD; hold Shift to run and drag to look. The atlas lists destinations and can mark one on the map. Five vehicles have distinct body designs and driving characteristics. The simulator includes a fixed step tire model, automatic gears, synthesized engine audio, a map and RPM display, and three graphics presets. Open Settings from the menu or HUD to adjust steering and look sensitivity. Preferences are saved in your browser. A WebGL capable browser with hardware acceleration is recommended.

## GitHub Pages

1. Push this repository to GitHub with the name `Driving-Simulator`.
2. In **Settings → Pages → Build and deployment**, set **Source** to **GitHub Actions**.
3. Push to `main` or run **Deploy to GitHub Pages** from the Actions tab.

The workflow builds and publishes `dist/`. Vite uses `/Driving-Simulator/` as its base path; update `vite.config.ts` if the repository name changes.

Outdoor destinations include a lighthouse, natural arch, waterfall, wind turbines, radio array and basalt columns. The driver opens the hinged door and steps out or back in; approach the driver’s door and press P to enter.

### Navigation

Open the Island Atlas with M and select a destination. Bright blue road arrows follow the fastest route using estimated road speeds. The gold rectangle marks a parking space and gold dots show the walking route to the entrance or viewpoint. Park there and press P to get out. The character turns toward the direction of travel when walking. Clear the route from the atlas.


### Apex Island and driving events

Cross the Golden Passage suspension bridge to Apex Island. Explore the circuit, pit garages, grandstand, driving school, acceleration strip, handling pad, parking practice lot, service bays and coastal cottages. Driveways connect building plots to the road network on both islands.

Press **T** near a course start to begin or cancel a timed run. Follow the circuit gates in order, run the acceleration strip, circle the handling pad, or park in the marked practice bay. The pit lane limits speed to 60 km/h. The atlas lists island attractions and guides you across the bridge.


### Archipelago

Golden Passage and Southwater Bridge provide separate crossings between the original island and Apex Island. Their approaches merge into the ring roads with open junctions. Apex Circuit has dedicated pit access; public driveways avoid the racing surface.

Follow the causeways from Apex Island to Mirage Adventure Island, Frostpeak Alpine Island and Dune Rally Island. Mirage features the Skywheel, Comet Coaster, carousel, Harbor Swing, Thunder Drop and Lagoon Spiral. Park and press **E** near a ride entrance to board; press E again to leave. Drive through the Mirage Car Wash slowly to activate the brushes and spray and remove accumulated dirt.

Timed events include the Boardwalk Sprint, Alpine Hill Run and Dune Stunt Run. Press **T** near a start to begin or cancel. The atlas lists attractions and event starts.
