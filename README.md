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
| C | Toggle chase / cockpit camera |
| L | Headlights |
| R | Reset to the nearest road |
| Esc | Pause / resume |
| Mouse drag | Orbit or look around |

The island connects downtown, a port, coastal town, mountain roads and a perimeter highway. Five vehicles have different speed, grip, braking and acceleration characteristics. The simulator includes a fixed step tire model, automatic gears, synthesized engine audio, a map and RPM display, and three graphics presets. A WebGL capable browser with hardware acceleration is recommended.

## GitHub Pages

1. Push this repository to GitHub with the name `Driving-Simulator`.
2. In **Settings → Pages → Build and deployment**, set **Source** to **GitHub Actions**.
3. Push to `main` or run **Deploy to GitHub Pages** from the Actions tab.

The workflow builds and publishes `dist/`. Vite uses `/Driving-Simulator/` as its base path; update `vite.config.ts` if the repository name changes.
