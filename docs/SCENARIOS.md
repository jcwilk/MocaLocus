# Headless scenarios

Quick sanity checks without a browser. Scenarios drive `createInitialState` + `stepSimulation` at 60 Hz and record typed events plus run metrics.

## Run

```bash
npm run scenarios              # all built-in scenarios (~30s)
npm run scenarios -- hero-left-wall chop-speeds
```

JSON event logs land in `scenario-out/<name>.json` (gitignored).

## Write a scenario

Add a definition in `src/scenario/scenarios.ts`:

- `name` — CLI filter string
- `setup(state)` — place actors, stances, timers; set `phase` to `playing`
- `timeline` — optional `InputCue[]` with `at` (seconds), `move`, `attack`, `heal`, pause actions, etc.
- `bots` — optional `(state, input) => void` hooks (e.g. approach boss and chop when gauge is full)
- `duration` — max sim seconds (keep under ~25s unless noted)
- `expect({ state, events, metrics })` — return a string to fail; omit/`undefined` to pass

Use `dumpCombatFrame(state)` from `src/scenario/frameDump.ts` when you need numeric hero/blade/hurtbox positions at a frame (no screenshots).

## Events

Recorded when `scenarioRecording` is on (the runner enables this):

| kind | meaning |
|------|--------|
| `hit_landed` | attacker, target, damage, `fullGauge`, optional `crit` |
| `damage_taken` | target, damage, optional `source` |
| `heal_applied` | target, amount, `fromQueue` |
| `heal_interrupted` | reserved for queued-heal failures |
| `boss_phase` | boss FSM state change |
| `imp_phase` | imp AI phase change |
| `stance_change` | companion stance |
| `knockdown` | entity entered knockdown reaction |
| `death` | entity died |
| `outcome` | `victory` or `defeat` |

## Metrics (every run)

- `heroDamageTaken`, `bossDamageTaken` (from events)
- `hitsByAttacker`
- `reversals` per character (≥0.3 move, >120° within 3 ticks)
- `maxStuckSeconds` — longest interval a mover wanted input but moved &lt;0.05 per tick
- `allyTimeToFirstHit` — seconds until each companion’s first `hit_landed`
- `outcome` — final `phase`