/**
 * Headless scenario runner.
 * Usage: node --experimental-strip-types scripts/scenarios/run.mjs [scenario-name ...]
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { runScenario, formatScenarioLine } from '../../src/scenario/runner.ts';
import { SCENARIOS, scenarioByName } from '../../src/scenario/scenarios.ts';

const OUT_DIR = join(process.cwd(), 'scenario-out');
const names = process.argv.slice(2);
const list = names.length ? names.map((n) => scenarioByName(n)).filter(Boolean) : SCENARIOS;

if (names.length && list.length !== names.length) {
  const missing = names.filter((n) => !scenarioByName(n));
  console.error(`Unknown scenario(s): ${missing.join(', ')}`);
  process.exit(2);
}

mkdirSync(OUT_DIR, { recursive: true });

let failed = 0;
for (const def of list) {
  const result = runScenario(def);
  const line = formatScenarioLine(def, result);
  console.log(line);
  const outPath = join(OUT_DIR, `${def.name}.json`);
  writeFileSync(
    outPath,
    JSON.stringify(
      {
        name: def.name,
        pass: result.pass,
        message: result.message,
        metrics: result.metrics,
        events: result.events,
      },
      null,
      2,
    ),
  );
  if (!result.pass) failed += 1;
}

process.exit(failed > 0 ? 1 : 0);