import type { Vec2 } from '../game/types.ts';
import { mulberry32 } from './wildsScene.ts';
import type { WildsMap } from './wildsScene.ts';
import { pushAwayFromArrival } from './wildsPatrols.ts';

export interface WildsLoreSite {
  id: string;
  pos: Vec2;
  standPoint: Vec2;
  radius: number;
  label: string;
  codexId: string;
  kind: 'monolith' | 'chaos_shrine';
}

export function spawnWildsLoreSites(map: WildsMap, seed: number, arrival: Vec2): WildsLoreSite[] {
  const rng = mulberry32(seed ^ 0xc0d3);
  const candidates = map.clearings.filter((c) => c.id !== map.arrivalId);
  if (!candidates.length) return [];
  const pick = (idx: number) => candidates[idx % candidates.length]!;
  const sites: WildsLoreSite[] = [];
  const kinds: WildsLoreSite['kind'][] = ['monolith', 'chaos_shrine'];
  for (let i = 0; i < kinds.length; i++) {
    const cl = pick(i + Math.floor(rng() * candidates.length));
    const angle = rng() * Math.PI * 2;
    const dist = cl.radius * (0.25 + rng() * 0.35);
    let pos: Vec2 = pushAwayFromArrival(
      {
        x: cl.center.x + Math.cos(angle) * dist,
        y: cl.center.y + Math.sin(angle) * dist * 0.65,
      },
      arrival,
      5.5,
    );
    const kind = kinds[i]!;
    const id = kind === 'monolith' ? 'wilds_monolith' : 'wilds_chaos_shrine';
    sites.push({
      id,
      pos,
      standPoint: { x: pos.x, y: pos.y + 0.85 },
      radius: 1.35,
      label: kind === 'monolith' ? 'Ancient Monolith' : 'Chaos Surge Shrine',
      codexId: kind === 'monolith' ? 'relic_wilds_monolith' : 'relic_chaos_shrine',
      kind,
    });
  }
  return sites;
}

export function wildsLoreTapHit(sites: WildsLoreSite[], world: Vec2): WildsLoreSite | undefined {
  let best: WildsLoreSite | undefined;
  let bestD = Infinity;
  for (const s of sites) {
    const d = Math.min(
      Math.hypot(s.pos.x - world.x, s.pos.y - world.y),
      Math.hypot(s.standPoint.x - world.x, s.standPoint.y - world.y),
    );
    const reach = s.radius + 0.55;
    if (d < reach && d < bestD) {
      best = s;
      bestD = d;
    }
  }
  return best;
}