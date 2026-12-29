let ctx: AudioContext | null = null;
let muted = false;

function ac(): AudioContext | null {
  if (muted) return null;
  if (!ctx) {
    try {
      ctx = new AudioContext();
    } catch {
      return null;
    }
  }
  return ctx;
}

export function unlockAudio(): void {
  const c = ac();
  if (c?.state === 'suspended') void c.resume();
}

export function toggleMute(): boolean {
  muted = !muted;
  if (muted && ctx) void ctx.suspend();
  else if (ctx) void ctx.resume();
  return muted;
}

export function isMuted(): boolean {
  return muted;
}

function tone(freq: number, dur: number, type: OscillatorType, gain = 0.08): void {
  const c = ac();
  if (!c) return;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.value = gain;
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur);
  o.connect(g);
  g.connect(c.destination);
  o.start();
  o.stop(c.currentTime + dur);
}

export function sfxSwing(): void {
  tone(420, 0.08, 'triangle', 0.06);
}

export function sfxHit(): void {
  tone(180, 0.12, 'square', 0.09);
}

export function sfxInterrupt(): void {
  tone(620, 0.15, 'sawtooth', 0.1);
  tone(880, 0.1, 'triangle', 0.06);
}

export function sfxShield(): void {
  tone(320, 0.25, 'sine', 0.07);
}

export function sfxDodge(): void {
  tone(520, 0.06, 'triangle', 0.05);
}

export function sfxHeal(): void {
  tone(740, 0.12, 'sine', 0.05);
}

export function sfxPause(): void {
  tone(260, 0.05, 'square', 0.04);
}

export function sfxMagma(): void {
  tone(90, 0.2, 'sawtooth', 0.12);
}

/** Boss directional claw sweep (quick, not magma). */
export function sfxBossSweep(): void {
  tone(340, 0.06, 'triangle', 0.07);
  tone(520, 0.09, 'sawtooth', 0.05);
}