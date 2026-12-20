/**
 * 環境音（雨・ラジオのノイズ）と、効果音のノイズの波形（純粋な関数）。
 * 乱数は固定シードの Rng だけを使う（同じ引数なら同じ音）。
 */
import { Rng } from '../../core/rng';

/** 2次のフィルター（RBJ）。kind に合わせて buf をその場で通す */
function biquad(buf: Float32Array, sr: number, kind: 'lowpass' | 'highpass' | 'bandpass', freq: number, q: number): void {
  const w = (2 * Math.PI * freq) / sr;
  const cos = Math.cos(w);
  const alpha = Math.sin(w) / (2 * q);
  let b0: number, b1: number, b2: number;
  if (kind === 'lowpass') {
    b0 = (1 - cos) / 2;
    b1 = 1 - cos;
    b2 = b0;
  } else if (kind === 'highpass') {
    b0 = (1 + cos) / 2;
    b1 = -(1 + cos);
    b2 = b0;
  } else {
    b0 = alpha;
    b1 = 0;
    b2 = -alpha;
  }
  const a0 = 1 + alpha;
  const a1 = -2 * cos;
  const a2 = 1 - alpha;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < buf.length; i++) {
    const x = buf[i] ?? 0;
    const y = (b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
    buf[i] = y;
  }
}

function white(n: number, rng: Rng): Float32Array<ArrayBuffer> {
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = rng.next() * 2 - 1;
  return out;
}

function normalizeRms(buf: Float32Array, target: number): void {
  let sum = 0;
  for (const v of buf) sum += v * v;
  const rms = Math.sqrt(sum / Math.max(1, buf.length));
  if (rms === 0) return;
  const k = target / rms;
  for (let i = 0; i < buf.length; i++) buf[i] = (buf[i] ?? 0) * k;
}

/** くり返しても継ぎ目が出ないように、終わりの fade 秒を頭に重ねて縮める */
function makeLoop(buf: Float32Array, sr: number, fade: number): Float32Array<ArrayBuffer> {
  const f = Math.floor(fade * sr);
  const n = buf.length - f;
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = buf[i] ?? 0;
  for (let i = 0; i < f; i++) {
    const k = i / f;
    out[i] = (buf[i] ?? 0) * Math.sqrt(k) + (buf[n + i] ?? 0) * Math.sqrt(1 - k);
  }
  return out;
}

/** 雨音（くり返し用）。サーッという音に、ときどき大きな雨粒の音がまじる */
export function renderRain(sr: number, seconds = 8, seed = 2026): Float32Array<ArrayBuffer> {
  const rng = new Rng(seed);
  const fade = 1;
  const n = Math.floor((seconds + fade) * sr);
  const bed = white(n, rng);
  biquad(bed, sr, 'lowpass', 2600, 0.7);
  biquad(bed, sr, 'highpass', 250, 0.7);
  // ゆっくり強くなったり弱くなったり（雨の波）
  const p1 = rng.next() * Math.PI * 2;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    bed[i] = (bed[i] ?? 0) * (0.8 + 0.12 * Math.sin(2 * Math.PI * 0.13 * t + p1) + 0.08 * Math.sin(2 * Math.PI * 0.31 * t));
  }
  // 雨粒（屋根や地面に当たるパチッという音）
  const drops = new Float32Array(n);
  const count = Math.floor((seconds + fade) * 22);
  for (let d = 0; d < count; d++) {
    const at = Math.floor(rng.next() * (n - sr * 0.05));
    const amp = 0.3 + rng.next() * 0.7;
    const len = Math.floor(sr * (0.006 + rng.next() * 0.01));
    for (let i = 0; i < len; i++) drops[at + i] = (drops[at + i] ?? 0) + (rng.next() * 2 - 1) * amp * Math.exp((-i / len) * 4);
  }
  biquad(drops, sr, 'bandpass', 3200, 0.9);
  normalizeRms(bed, 1);
  normalizeRms(drops, 0.35);
  for (let i = 0; i < n; i++) bed[i] = (bed[i] ?? 0) + (drops[i] ?? 0);
  normalizeRms(bed, 0.18);
  // 大きな雨粒が飛び出さないように、やわらかく抑える
  for (let i = 0; i < n; i++) bed[i] = 0.9 * Math.tanh((bed[i] ?? 0) / 0.9);
  return makeLoop(bed, sr, fade);
}

/** ラジオのノイズ（1回だけ）。ザーッという音、プツッという雑音、合わない局の口笛のような音 */
export function renderRadio(sr: number, seconds = 3.5, seed = 1994): Float32Array<ArrayBuffer> {
  const rng = new Rng(seed);
  const n = Math.floor(seconds * sr);
  const out = white(n, rng);
  biquad(out, sr, 'bandpass', 1400, 0.6);
  // 電波のゆらぎ
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    out[i] = (out[i] ?? 0) * (0.65 + 0.35 * Math.sin(2 * Math.PI * 5.3 * t) * Math.sin(2 * Math.PI * 0.7 * t));
  }
  normalizeRms(out, 1);
  // プツッ
  for (let k = 0; k < Math.floor(seconds * 9); k++) {
    const at = Math.floor(rng.next() * (n - 200));
    const amp = (rng.next() * 2 - 1) * 3;
    for (let i = 0; i < 60; i++) out[at + i] = (out[at + i] ?? 0) + amp * Math.exp(-i / 8);
  }
  // 局を探す口笛（高さがゆっくり下がる）
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const f = 1500 - 500 * (t / seconds) + 30 * Math.sin(2 * Math.PI * 3 * t);
    ph += f / sr;
    out[i] = (out[i] ?? 0) + 0.25 * Math.sin(2 * Math.PI * ph);
  }
  // 入りと終わりをなめらかに
  const edge = Math.floor(0.25 * sr);
  for (let i = 0; i < edge; i++) {
    const k = i / edge;
    out[i] = (out[i] ?? 0) * k;
    out[n - 1 - i] = (out[n - 1 - i] ?? 0) * k;
  }
  normalizeRms(out, 0.2);
  for (let i = 0; i < n; i++) out[i] = Math.max(-0.95, Math.min(0.95, out[i] ?? 0));
  return out;
}

/** 効果音用の白いノイズ（1秒） */
export function whiteNoise(sr: number, seed = 77): Float32Array<ArrayBuffer> {
  return white(sr, new Rng(seed));
}
