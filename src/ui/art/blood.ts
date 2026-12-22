/**
 * 血しぶき（コードで描く）。場面の絵（512×288）の上に差し色で重ねる。
 * 固定シードの Rng を使うので、同じ場面では同じ形になる。まん中はあけて、絵が見えるようにする。
 */
import { Rng } from '../../core/rng';

export const BLOOD_W = 512;
export const BLOOD_H = 288;

/** 1＝血のある画素。weak は飛び散りを少なくする */
export function bloodCells(seed: number, weak = false): Uint8Array {
  const rng = new Rng(seed);
  const cells = new Uint8Array(BLOOD_W * BLOOD_H);
  const span = (a: number, b: number): number => a + rng.next() * (b - a);
  const dot = (x: number, y: number): void => {
    const xx = Math.round(x);
    const yy = Math.round(y);
    if (xx >= 0 && xx < BLOOD_W && yy >= 0 && yy < BLOOD_H) cells[yy * BLOOD_W + xx] = 1;
  };
  const disc = (cx: number, cy: number, r: number): void => {
    for (let y = -Math.ceil(r); y <= r; y++) for (let x = -Math.ceil(r); x <= r; x++) if (x * x + y * y <= r * r) dot(cx + x, cy + y);
  };
  /** ふちのでこぼこしたかたまり */
  const blob = (cx: number, cy: number, r: number): void => {
    const waves = [3, 5, 8, 13].map((n) => ({ n, a: span(0.05, 0.16), p: span(0, 6.28) }));
    const max = Math.ceil(r * 1.6);
    for (let y = -max; y <= max; y++)
      for (let x = -max; x <= max; x++) {
        const t = Math.atan2(y, x);
        const edge = r * (1 + waves.reduce((s, w) => s + w.a * Math.sin(w.n * t + w.p), 0));
        if (Math.hypot(x, y) <= edge) dot(cx + x, cy + y);
      }
  };
  /** 下へたれる筋。先が丸い */
  const drip = (x: number, y: number, len: number, w: number): void => {
    for (let i = 0; i < len; i++) disc(x, y + i, i > len - 6 ? w + 1 : w * (1 - (0.4 * i) / len));
  };
  const splat = (cx: number, cy: number, r: number, drops: number, away: number): void => {
    blob(cx, cy, r);
    for (let i = 0; i < drops; i++) {
      const t = away + span(-1.1, 1.1);
      const far = r * (1.1 + rng.next() * rng.next() * 5);
      const size = Math.max(0.6, (r / far) * span(1.5, 5));
      // 遠くへ飛んだしずくほど、飛んだ向きに細長い
      const tail = (far / r) * 2.2;
      for (let k = 0; k < tail; k++) disc(cx + Math.cos(t) * (far + k), cy + Math.sin(t) * (far + k), size * (1 - (0.7 * k) / tail));
    }
    for (let i = 0; i < (weak ? 1 : 3); i++) drip(cx + span(-0.7, 0.7) * r, cy + r * 0.4, span(r, r * 3.2), span(1.2, 2.6));
  };
  splat(span(440, 480), span(18, 44), weak ? 20 : 32, weak ? 14 : 46, 2.5);
  if (!weak) {
    splat(span(14, 46), span(190, 230), 20, 26, -0.5);
    splat(span(150, 210), span(4, 14), 9, 14, 1.4);
  }
  return cells;
}

/** 血しぶきを描く（背景は透明） */
export function drawBlood(g: CanvasRenderingContext2D, seed: number, weak: boolean, color: string): void {
  g.clearRect(0, 0, BLOOD_W, BLOOD_H);
  g.fillStyle = color;
  const cells = bloodCells(seed, weak);
  for (let i = 0; i < cells.length; i++) if (cells[i]) g.fillRect(i % BLOOD_W, Math.floor(i / BLOOD_W), 1, 1);
}
