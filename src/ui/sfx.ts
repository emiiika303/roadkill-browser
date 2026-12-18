/**
 * ファミコン風の短い効果音（矩形波）。
 * ブラウザの制限に合わせ、最初の操作の後にだけ音を出す（GDD 4.3）。
 */
let ctx: AudioContext | null = null;
let muted = false;

export function setMuted(value: boolean): void {
  muted = value;
}

export function isMuted(): boolean {
  return muted;
}

function audio(): AudioContext | null {
  if (muted) return null;
  if (!ctx) {
    try {
      ctx = new AudioContext();
    } catch {
      return null;
    }
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

function blip(freq: number, duration: number, volume = 0.05, slideTo?: number): void {
  const ac = audio();
  if (!ac) return;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = 'square';
  osc.frequency.setValueAtTime(freq, ac.currentTime);
  if (slideTo) osc.frequency.linearRampToValueAtTime(slideTo, ac.currentTime + duration);
  gain.gain.setValueAtTime(volume, ac.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + duration);
  osc.connect(gain).connect(ac.destination);
  osc.start();
  osc.stop(ac.currentTime + duration);
}

export const sfx = {
  move: () => blip(660, 0.05),
  decide: () => blip(880, 0.12, 0.05, 1320),
  cancel: () => blip(330, 0.12, 0.05, 220),
  text: () => blip(1200, 0.015, 0.02),
  hit: () => blip(180, 0.18, 0.07, 60),
  strike: () => blip(520, 0.08, 0.05, 260),
  good: () => {
    blip(660, 0.08, 0.04);
    setTimeout(() => blip(990, 0.12, 0.04), 80);
  },
  alarm: () => blip(240, 0.3, 0.05, 480),
};
