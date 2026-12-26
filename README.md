# MocaLocus

Roguelike action RPG prototype — **Abobatheosis Inn** hub, **Surreal Magical Wilds** portal runs, companions, mutations, and modular magic items.

## Play locally

```bash
npm install
npm run dev
```

Open the URL Vite prints (paths use `/MocaLocus/` base for GitHub Pages parity).

## Build

```bash
npx tsc --noEmit
npm run build
```

## Controls (first slice)

| Context | Input |
| --- | --- |
| Inn / Wilds | WASD move, **E** interact |
| Combat | Mouse aim, LMB attack, **Q** regen, **E** chaos, **R** crystal slam, **Shift** dash, **Space** pause, **1–4** switch character |
| UI | **C** character sheet, **F5** save slot 1, **Esc** menu / close |

## GitHub Pages

Pushes to `master` or `main` run `.github/workflows/deploy.yml` (TypeScript check, Vite build, Pages deploy with PWA assets).

Live site: https://jcwilk.github.io/MocaLocus/

## Screenshots

```bash
npm run build
node scripts/capture-screenshots.mjs
```

Outputs 1280×720 PNGs under `screenshots/`.