import { parseLevelId, type LevelId } from './levels.ts';

export interface ScenarioLocation {
  pathname: string;
  search: string;
  hash: string;
}

/** ?scenario= selects the level; ?level= remains an alias. */
export function parseScenarioUrl(search: string): LevelId | null {
  const params = new URLSearchParams(search);
  return parseLevelId(params.get('scenario')) ?? parseLevelId(params.get('level'));
}

/** Seed from ?seed=<positive integer>, or null when missing or invalid. */
export function parseSeedUrl(search: string): number | null {
  const raw = new URLSearchParams(search).get('seed');
  if (raw == null || !/^\d+$/.test(raw)) return null;
  const n = Number(raw);
  return Number.isSafeInteger(n) && n > 0 && n <= 0xffffffff ? n : null;
}

/** Same path and hash, with ?scenario= set and other query params preserved. Corridors also carry ?seed=. */
export function buildScenarioUrl(location: ScenarioLocation, id: LevelId, seed?: number | null): string {
  const kept = location.search
    .replace(/^\?/, '')
    .split('&')
    .filter((part) => {
      if (!part) return false;
      const key = [...new URLSearchParams(part).keys()][0];
      return key !== 'scenario' && key !== 'level' && key !== 'seed';
    });
  kept.push('scenario=' + id);
  if (id === 'corridors' && seed != null) kept.push('seed=' + seed);
  return location.pathname + '?' + kept.join('&') + location.hash;
}
