import { describe, expect, it } from 'vitest';
import { buildScenarioUrl, parseScenarioUrl, parseSeedUrl } from '../src/scenarioUrl.ts';

describe('scenario URL', () => {
  it('parses ?scenario= for both levels', () => {
    expect(parseScenarioUrl('?scenario=arena')).toBe('arena');
    expect(parseScenarioUrl('?scenario=corridors')).toBe('corridors');
  });

  it('accepts the ?level= alias and lets ?scenario= take precedence', () => {
    expect(parseScenarioUrl('?level=corridors')).toBe('corridors');
    expect(parseScenarioUrl('?level=arena')).toBe('arena');
    expect(parseScenarioUrl('?level=arena&scenario=corridors')).toBe('corridors');
    expect(parseScenarioUrl('?scenario=unknown&level=corridors')).toBe('corridors');
  });

  it('returns null when no known scenario is given', () => {
    expect(parseScenarioUrl('')).toBeNull();
    expect(parseScenarioUrl('?hitboxes')).toBeNull();
    expect(parseScenarioUrl('?scenario=unknown')).toBeNull();
  });

  it('builds a URL that keeps the Pages path, other params and hash', () => {
    const url = buildScenarioUrl(
      { pathname: '/MocaLocus/', search: '?hitboxes&level=arena', hash: '#top' },
      'corridors',
    );
    expect(url).toBe('/MocaLocus/?hitboxes&scenario=corridors#top');
    const parsed = new URL(url, 'https://example.com');
    expect(parsed.pathname).toBe('/MocaLocus/');
    expect(parsed.searchParams.has('hitboxes')).toBe(true);
    expect(parseScenarioUrl(parsed.search)).toBe('corridors');
  });

  it('replaces an existing scenario instead of duplicating it', () => {
    expect(
      buildScenarioUrl({ pathname: '/MocaLocus/', search: '?scenario=corridors&x=a%20b', hash: '' }, 'arena'),
    ).toBe('/MocaLocus/?x=a%20b&scenario=arena');
    expect(buildScenarioUrl({ pathname: '/MocaLocus/', search: '', hash: '' }, 'arena')).toBe(
      '/MocaLocus/?scenario=arena',
    );
  });

  it('parses a positive integer seed and rejects invalid seeds', () => {
    expect(parseSeedUrl('?scenario=corridors&seed=123')).toBe(123);
    expect(parseSeedUrl('?scenario=corridors')).toBeNull();
    expect(parseSeedUrl('?seed=0')).toBeNull();
    expect(parseSeedUrl('?seed=-4')).toBeNull();
    expect(parseSeedUrl('?seed=abc')).toBeNull();
    expect(parseSeedUrl('?seed=1.5')).toBeNull();
  });

  it('adds the seed for corridors only and replaces an old seed', () => {
    expect(buildScenarioUrl({ pathname: '/MocaLocus/', search: '?hitboxes', hash: '' }, 'corridors', 77)).toBe(
      '/MocaLocus/?hitboxes&scenario=corridors&seed=77',
    );
    expect(
      buildScenarioUrl({ pathname: '/MocaLocus/', search: '?scenario=corridors&seed=5', hash: '' }, 'corridors', 9),
    ).toBe('/MocaLocus/?scenario=corridors&seed=9');
    expect(buildScenarioUrl({ pathname: '/MocaLocus/', search: '?scenario=corridors&seed=5', hash: '' }, 'arena')).toBe(
      '/MocaLocus/?scenario=arena',
    );
  });
});
