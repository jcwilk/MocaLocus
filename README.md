# MocaLocus — Read the Wind-Up (`v0.1.0-rwu`)

Lean 30-second calibration prototype: engage a wilds skirmish, **pause** on the Stone Golem’s magma slam wind-up, queue **Interrupt / Shield / Dodge / Heal**, then unpause for instant payoff.

Previous `v0.10.x` lives on branch [`legacy_v1`](https://github.com/jcwilk/MocaLocus/tree/legacy_v1).

## Develop

```bash
npm install
npm run dev
```

## Verify

```bash
npm run typecheck
npm run build
npm test
```

## QA hook

`window.__RWU__` exposes live `state`, `layout`, and helpers for Playwright runs.

Deployed via GitHub Pages from `master` (`.github/workflows/deploy.yml`).