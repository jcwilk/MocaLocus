import assert from 'node:assert/strict';
import { coverDestRect, coverScale } from '../src/render/imageFit.ts';

const INN_ART = { w: 1280, h: 720 };
const WILDS_ART = { w: 1280, h: 720 };

const VIEWPORTS: { name: string; w: number; h: number }[] = [
  { name: 'android-portrait-412x915', w: 412, h: 915 },
  { name: 'android-portrait-360x780', w: 360, h: 780 },
  { name: 'android-landscape-780x360', w: 780, h: 360 },
  { name: 'desktop-1280x720', w: 1280, h: 720 },
];

function testUniformCoverScale(): void {
  for (const vp of VIEWPORTS) {
    for (const art of [INN_ART, WILDS_ART]) {
      const scale = coverScale(vp.w, vp.h, art.w, art.h);
      const dest = coverDestRect(vp.w, vp.h, art.w, art.h);
      assert.equal(dest.scaleX, dest.scaleY, `${vp.name}: scale axes must match`);
      assert.equal(dest.scaleX, scale, `${vp.name}: coverDestRect scale mismatch`);
      const impliedScaleX = dest.w / art.w;
      const impliedScaleY = dest.h / art.h;
      assert.equal(impliedScaleX, impliedScaleY, `${vp.name}: implied draw scales must match`);
      assert.ok(dest.w >= vp.w - 0.001 && dest.h >= vp.h - 0.001, `${vp.name}: cover must fill viewport`);
      assert.ok(
        Math.abs(dest.w / dest.h - art.w / art.h) < 1e-9,
        `${vp.name}: drawn aspect must match source art`,
      );
    }
  }
}

testUniformCoverScale();
console.log('image-fit unit tests passed');