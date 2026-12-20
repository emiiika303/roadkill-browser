/**
 * ファミコン風の短い効果音（矩形波）。
 * 音量は設定の「効果音」に従う（audio/output.ts）。最初の操作の後にだけ音を出す（GDD 4.3）。
 */
import { sfxOutput } from './audio/output';

function blip(freq: number, duration: number, volume = 0.05, slideTo?: number): void {
  const o = sfxOutput();
  if (!o) return;
  const { ctx: ac, out } = o;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = 'square';
  osc.frequency.setValueAtTime(freq, ac.currentTime);
  if (slideTo) osc.frequency.linearRampToValueAtTime(slideTo, ac.currentTime + duration);
  gain.gain.setValueAtTime(volume, ac.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + duration);
  osc.connect(gain).connect(out);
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
