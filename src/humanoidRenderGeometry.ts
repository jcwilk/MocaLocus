import type { MinimalLimbPose } from './animation.ts';
import { HUMANOID_DRAW, limbEndFromDeg } from './poseGeometry.ts';

const FRAME_INSET = 3;

/** Inner play surface in screen pixels — matches `drawArenaFrameOutline`. */
export function playSurfaceScreenRect(draw: {
  drawX: number;
  drawY: number;
  drawW: number;
  drawH: number;
}): { x: number; y: number; w: number; h: number } {
  return {
    x: draw.drawX + FRAME_INSET,
    y: draw.drawY + FRAME_INSET,
    w: draw.drawW - FRAME_INSET * 2,
    h: draw.drawH - FRAME_INSET * 2,
  };
}

function scaled(scale: number, v: number): number {
  return v * scale;
}

/** Foot Y in torso-local space after the same math as `drawHumanoidPose` (post scale-fix). */
export function humanoidScreenFootY(
  scale: number,
  pose: MinimalLimbPose,
  squash = 0,
): { footLy: number; footRy: number; groundLocalY: number } {
  const bodyH = HUMANOID_DRAW.bodyH - squash;
  const bh = scaled(scale, bodyH);
  const hipY = bh / 2 - scaled(scale, HUMANOID_DRAW.hipInset);
  const legLenW = HUMANOID_DRAW.feetToTorso - HUMANOID_DRAW.bodyH / 2 + HUMANOID_DRAW.hipInset;
  const bw = scaled(scale, HUMANOID_DRAW.bodyW);
  const footL = limbEndFromDeg(-bw / 4, hipY, pose.legDegL, scaled(scale, legLenW));
  const footR = limbEndFromDeg(bw / 4, hipY, pose.legDegR, scaled(scale, legLenW));
  return {
    footLy: footL.y,
    footRy: footR.y,
    groundLocalY: scaled(scale, HUMANOID_DRAW.feetToTorso),
  };
}

export function humanoidNormalizedFootGeometry(
  pose: MinimalLimbPose,
  scale: number,
): { footLy: number; footRy: number; groundY: number } {
  const { footLy, footRy, groundLocalY } = humanoidScreenFootY(scale, pose);
  return {
    footLy: footLy / scale,
    footRy: footRy / scale,
    groundY: groundLocalY / scale,
  };
}