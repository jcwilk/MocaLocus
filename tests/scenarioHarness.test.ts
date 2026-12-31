import { describe, expect, it } from 'vitest';
import { runScenario } from '../src/scenario/runner.ts';
import { FAST_SCENARIO_NAMES, scenarioByName } from '../src/scenario/scenarios.ts';

describe('scenario harness smoke', () => {
  for (const name of FAST_SCENARIO_NAMES) {
    it(
      `runs ${name} headless`,
      () => {
        const def = scenarioByName(name);
        expect(def).toBeDefined();
        const result = runScenario(def!);
        expect(result.pass, result.message).toBe(true);
      },
      15_000,
    );
  }
});