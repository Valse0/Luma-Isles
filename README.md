# Luma Isles

**Luma Isles** is a stylized voxel puzzle game about designing small island power networks. The player connects generators, batteries, cables, distributors, switches, and devices to deliver reliable energy before nightfall.

During the night, the system is tested: lighthouses and other required devices must receive enough power for ships to navigate safely.

## Project status

Pre-production / game design phase.

The current source of truth for gameplay decisions is:

- [Game Design Document](docs/GAME_DESIGN.md)

Technical decisions, architecture and the milestone roadmap live in:

- [Technical Plan](docs/TECH_PLAN.md)

## Technology

- **Engine:** Three.js + TypeScript + Vite
- **Platforms:** Web (GitHub Pages / itch.io) and Android (Capacitor), from a single codebase
- **Art:** procedural voxel/low-poly generated in code; hero models authored with Blender (Python) and exported as GLB. No third-party asset packs.

## Development

Requires Node 22+.

```bash
npm install
npm run dev        # local dev server
npm test           # simulation and level tests
npm run typecheck
npm run build      # production web build in dist/
npm run shot       # headless-Chrome screenshots (see tools/shots/shot.mjs)
npm run e2e        # plays all 10 levels through the real UI with touch taps (needs a build first)
```

Code layout: `src/core` is pure TypeScript (grid, pieces, energy simulation) with no DOM or Three.js; `src/data/levels` holds level JSON; `src/game` is the DOM-free player logic (tap rules, progress, energy-flow directions); `src/render` is the Three.js scene; `src/ui` is the menu, HUD and input; `src/i18n` holds the text tables.

URL options for testing: `?level=N` jumps into a level, `?unlock=all` opens every level, `?lang=tr|en`, `?quality=high|low|auto`.

## Core pillars

- **Build, then test:** construct the network during the day and validate it at night.
- **Understandable systems:** energy flow, storage, demand, and connection failures are communicated clearly.
- **Touch-first interaction:** select parts from a hotbar and place them on an island grid.
- **Progressive puzzles:** introduce mechanics gradually and combine them into increasingly demanding island challenges.
- **Calm presentation:** colorful voxel islands, serene ocean environments, and satisfying energy-flow feedback.

## Design constraints

- No playable character.
- The player interacts directly with the island from a fixed, elevated isometric camera.
- The game is a puzzle experience, not a survival or open-world simulation.
- The first playable milestone is intentionally limited in scope.

See [docs/GAME_DESIGN.md](docs/GAME_DESIGN.md) for the complete design baseline.
