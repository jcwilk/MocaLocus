# MocaLocus — Read the Wind-Up (`v0.2.0-rwu-som`)

Ground-up melee calibration: *Secret of Mana*–style 60 Hz movement, recharge-gated deeds, and a meadow skirmish against imps and the **Stone Guardian**. **Pause** on the magma slam wind-up, queue **Break / Shield / Dodge / Heal**, then resume for instant payoff.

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