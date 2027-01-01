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

/** Same path and hash, with ?scenario= set and other query params preserved. */
export function buildScenarioUrl(location: ScenarioLocation, id: LevelId): string {
  const kept = location.search
    .replace(/^\?/, '')
    .split('&')
    .filter((part) => {
      if (!part) return false;
      const key = [...new URLSearchParams(part).keys()][0];
      return key !== 'scenario' && key !== 'level';
    });
  kept.push('scenario=' + id);
  return location.pathname + '?' + kept.join('&') + location.hash;
}
