/** Painterly art pack — loaded from `public/assets/` via Vite base URL. */

export type GameAssets = {
  envInnHub: HTMLImageElement;
  envWildsClearing: HTMLImageElement;
  portraitHero: HTMLImageElement;
  portraitCompanion: HTMLImageElement;
  portraitNpcGnome: HTMLImageElement;
  spriteHero: HTMLImageElement;
  spriteCompanion: HTMLImageElement;
  spriteEnemyPack: HTMLImageElement;
  spriteMiniboss: HTMLImageElement;
};

let cache: GameAssets | null = null;

export function assetUrl(relative: string): string {
  const base = import.meta.env.BASE_URL;
  const path = relative.startsWith('/') ? relative.slice(1) : relative;
  return `${base}${path}`;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load image: ${src}`));
    img.src = src;
  });
}

export async function loadGameAssets(): Promise<GameAssets> {
  if (cache) return cache;
  const webpOrJpg = async (webp: string, jpg: string) => {
    try {
      return await loadImage(assetUrl(webp));
    } catch {
      return loadImage(assetUrl(jpg));
    }
  };
  const [
    envInnHub,
    envWildsClearing,
    portraitHero,
    portraitCompanion,
    portraitNpcGnome,
    spriteHero,
    spriteCompanion,
    spriteEnemyPack,
    spriteMiniboss,
  ] = await Promise.all([
    webpOrJpg('assets/env-inn-hub.webp', 'assets/env-inn-hub.jpg'),
    webpOrJpg('assets/env-wilds-clearing.webp', 'assets/env-wilds-clearing.jpg'),
    loadImage(assetUrl('assets/portrait-hero.png')),
    loadImage(assetUrl('assets/portrait-companion.png')),
    loadImage(assetUrl('assets/portrait-npc-gnome.png')),
    loadImage(assetUrl('assets/sprite-hero-alpha.png')),
    loadImage(assetUrl('assets/sprite-companion-alpha.png')),
    loadImage(assetUrl('assets/sprite-enemy-pack-alpha.png')),
    loadImage(assetUrl('assets/sprite-miniboss-alpha.png')),
  ]);
  cache = {
    envInnHub,
    envWildsClearing,
    portraitHero,
    portraitCompanion,
    portraitNpcGnome,
    spriteHero,
    spriteCompanion,
    spriteEnemyPack,
    spriteMiniboss,
  };
  return cache;
}

export function getGameAssets(): GameAssets | null {
  return cache;
}