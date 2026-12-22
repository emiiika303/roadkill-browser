/**
 * 用意された場面の絵（assets/scenes/、512×288の白黒の線画）を、紙とインクの色で組み立てる。
 * 時間帯と停電の暗さは網点で、大規模火災は遠くの炎、道の封鎖は手前の車止めで重ねる。
 * 組み立てた絵は使い回し、毎コマ描くのは雨だけにする。
 */
import { Rng } from '../../core/rng';
import { INDOOR_SCENES } from '../../core/scenes';
import { hasScene, overlayImage, sceneImage } from './images';
import { INK } from './ink';
import type { SceneOpts } from './scenes';

export const ART_W = 512;
export const ART_H = 288;

const rgb = (h: string): [number, number, number] => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const PAPER = rgb(INK.paper);
const INKC = rgb(INK.ink);
const ACCENT = rgb(INK.accent);

/** 1マスの色。0＝紙、1＝インク、2＝差し色 */
export type Cells = Uint8Array;

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);

/** 網点の濃さ（上の端と、下のほう）。null なら網点なし */
export type Tone = { top: number; bottom: number } | null;

/** 屋内の絵か。拠点の部屋（safehouse_○○）と専用の画面（act_○○）も屋内 */
export const isIndoorArt = (id: string): boolean => INDOOR_SCENES.has(id) || id.startsWith('safehouse_') || id.startsWith('act_');

/** 時間帯と停電から、場面の暗さを決める。屋内は、停電した夕方・夜だけ暗くする */
export function toneFor(sceneId: string, period: SceneOpts['period'], blackout: boolean): Tone {
  const night = period === '夜';
  if (!night && period !== '夕') return null;
  if (isIndoorArt(sceneId) && sceneId !== 'shopping') return blackout ? { top: 0.45, bottom: 0.25 } : null;
  if (night) return blackout ? { top: 0.8, bottom: 0.45 } : { top: 0.55, bottom: 0.25 };
  return { top: 0.25, bottom: 0 };
}

/** 大部分が黒い絵（もともと夜の絵）か */
export function isDark(cells: Cells): boolean {
  let n = 0;
  for (const v of cells) n += v === 1 ? 1 : 0;
  return n > cells.length * 0.7;
}

/** 白い部分に網点を打つ。線が読めるように、線のすぐとなりには打たない */
export function applyTone(cells: Cells, w: number, h: number, tone: Tone): Cells {
  if (!tone) return cells;
  const out = cells.slice();
  for (let y = 0; y < h; y++) {
    const level = tone.top + (tone.bottom - tone.top) * Math.min(1, y / (h * 0.75));
    for (let x = 0; x < w; x++) {
      if (cells[y * w + x] !== 0) continue;
      if ((BAYER[((y >> 1) & 3) * 4 + ((x >> 1) & 3)] ?? 1) >= level) continue;
      let near = false;
      for (let dy = -1; dy <= 1 && !near; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx;
          const yy = y + dy;
          if (xx >= 0 && xx < w && yy >= 0 && yy < h && cells[yy * w + xx] !== 0) near = true;
        }
      if (!near) out[y * w + x] = 1;
    }
  }
  return out;
}

/** その列で、上から見て空がどこまで続くか（電線のような細い線は通り抜ける） */
export function skyBottom(cells: Cells, w: number, x: number, limit: number): number {
  let run = 0;
  for (let y = 0; y < limit; y++) {
    let dark = 0;
    for (let xx = Math.max(0, x - 2); xx <= Math.min(w - 1, x + 2); xx++) if (cells[y * w + xx] === 1) dark++;
    run = dark >= 3 ? run + 1 : 0;
    if (run >= 4) return y - 3;
  }
  return limit;
}

/** 遠くの火災の位置（炎の中心のx、炎の下の端のy）と大きさ（省くと1/2）。屋外の場面だけ */
export const FIRE_AT: Record<string, [x: number, y: number, scale?: number]> = {
  residential: [290, 150],
  station: [400, 118],
  highway: [330, 112],
  industrial: [110, 105],
  school: [330, 112],
  river: [330, 92],
  farm: [430, 100],
  bus: [370, 92],
  gasstation: [400, 85],
  oldhouse: [130, 100],
  koban: [430, 95],
  platform: [400, 105],
  hospital: [130, 132],
  hospital_night: [400, 170],
  escape_road: [250, 140],
  escape_bridge: [300, 85],
  city_panorama: [215, 152, 0.25],
};

/** 太陽と月の範囲（x・y・幅・高さ）。雨の回は空の色で塗って消す。夜の絵は月 */
export const SKY_BODY: Record<string, [x: number, y: number, w: number, h: number]> = {
  hospital: [100, 27, 26, 27],
  hospital_night: [102, 32, 17, 20],
  escape_road: [300, 80, 17, 13],
};
export function hideSkyBody(cells: Cells, w: number, sceneId: string, sky: 0 | 1): void {
  const box = SKY_BODY[sceneId];
  if (!box) return;
  for (let y = box[1]; y < box[1] + box[3]; y++) cells.fill(sky, y * w + box[0], y * w + box[0] + box[2]);
}

function pixels(img: HTMLImageElement, w: number, h: number): Uint8ClampedArray | null {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const g = cv.getContext('2d', { willReadFrequently: true });
  if (!g) return null;
  g.imageSmoothingEnabled = false;
  g.drawImage(img, 0, 0, w, h);
  return g.getImageData(0, 0, w, h).data;
}
/** 絵の1画素を、紙・インク・差し色（透明なら null）に置き換える */
function cellAt(d: Uint8ClampedArray, i: number): 0 | 1 | 2 | null {
  if ((d[i + 3] ?? 0) < 128) return null;
  const r = d[i] ?? 0;
  const g = d[i + 1] ?? 0;
  const b = d[i + 2] ?? 0;
  if (r > 80 && r > g * 1.55 && r > b * 1.55) return 2;
  return 0.299 * r + 0.587 * g + 0.114 * b > 128 ? 0 : 1;
}

/** 重ね絵の中身が入っている範囲（炎の絵は、上下左右に余白がある） */
const FIRE_BOX = { x: 20, y: 0, w: 488, h: 214 };

function addFire(out: Cells, base: Cells, free: boolean, at: [x: number, y: number, scale?: number], img: HTMLImageElement): void {
  const k = at[2] ?? 0.5;
  const w = ART_W * k;
  const h = ART_H * k;
  const d = pixels(img, w, h);
  if (!d) return;
  const box = { x: FIRE_BOX.x * k, y: FIRE_BOX.y * k, w: FIRE_BOX.w * k, h: FIRE_BOX.h * k };
  const left = at[0] - box.w / 2;
  const top = at[1] - box.h;
  for (let x = 0; x < box.w; x++) {
    const X = Math.round(left + x);
    if (X < 0 || X >= ART_W) continue;
    // 建物や山の向こうに見えるように、空の部分にだけ描く（夜の絵と、街を見おろす全景では、そのまま重ねる）
    const limit = free ? at[1] : skyBottom(base, ART_W, X, at[1]);
    for (let y = 0; y < box.h; y++) {
      const Y = Math.round(top + y);
      if (Y < 0 || Y >= limit) continue;
      const v = cellAt(d, ((y + box.y) * w + x + box.x) * 4);
      if (v !== null) out[Y * ART_W + X] = v;
    }
  }
}

export interface ArtOpts {
  period: SceneOpts['period'];
  blackout: boolean;
  fire: boolean;
  blockade: boolean;
  /** 雨の回（太陽と月を隠す） */
  rainy: boolean;
}

const cache = new Map<string, { cv: HTMLCanvasElement; dark: boolean }>();
const CACHE_MAX = 8;

/** 組み立てた場面の絵（512×288）。絵がない・まだ読めていなければ null */
export function sceneArt(scene: string, o: ArtOpts): { cv: HTMLCanvasElement; dark: boolean } | null {
  // 夜の絵（○○_night）が用意されていれば、夜はそちらを使う
  const sceneId = o.period === '夜' && hasScene(`${scene}_night`) ? `${scene}_night` : scene;
  const img = sceneImage(sceneId);
  if (!img) return null;
  const fireAt = o.fire ? FIRE_AT[sceneId] : undefined;
  const fire = fireAt ? overlayImage('fire') : null;
  const block = o.blockade ? overlayImage('blockade') : null;
  const tone = toneFor(sceneId, o.period, o.blackout);
  const key = [sceneId, tone ? `${tone.top}-${tone.bottom}` : '', fire ? 'f' : '', block ? 'b' : '', o.rainy && SKY_BODY[sceneId] ? 'r' : ''].join('|');
  const hit = cache.get(key);
  if (hit) return hit;
  const d = pixels(img, ART_W, ART_H);
  const cv = document.createElement('canvas');
  cv.width = ART_W;
  cv.height = ART_H;
  const g = cv.getContext('2d');
  if (!d || !g) return null;
  const base: Cells = new Uint8Array(ART_W * ART_H);
  for (let i = 0; i < base.length; i++) base[i] = cellAt(d, i * 4) ?? 0;
  const dark = isDark(base);
  if (o.rainy) hideSkyBody(base, ART_W, sceneId, dark ? 1 : 0);
  const out = (dark ? base : applyTone(base, ART_W, ART_H, tone)).slice();
  if (fire && fireAt) addFire(out, base, dark || sceneId === 'city_panorama', fireAt, fire);
  if (block) {
    const bd = pixels(block, ART_W, ART_H);
    if (bd)
      for (let i = 0; i < out.length; i++) {
        const v = cellAt(bd, i * 4);
        if (v !== null) out[i] = v;
      }
  }
  const image = g.createImageData(ART_W, ART_H);
  for (let i = 0; i < out.length; i++) {
    const col = out[i] === 2 ? ACCENT : out[i] === 1 ? INKC : PAPER;
    image.data.set([col[0], col[1], col[2], 255], i * 4);
  }
  g.putImageData(image, 0, 0);
  const made = { cv, dark };
  if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value ?? '');
  cache.set(key, made);
  return made;
}

/** 雨の筋。明るいところでも暗いところでも見えるように、紙とインクの線を並べる（scale＝絵の1画素の大きさ） */
export function drawArtRain(ctx: CanvasRenderingContext2D, sceneId: string, frame: number, scale: number): void {
  if (isIndoorArt(sceneId) && sceneId !== 'shopping') return;
  const n = sceneId === 'shopping' ? 14 : 70;
  const rng = new Rng(4242);
  for (let i = 0; i < n; i++) {
    const x = rng.int(0, ART_W - 1);
    const speed = rng.int(10, 16);
    const y = ((rng.int(0, ART_H) + frame * speed) % (ART_H + 20)) - 10;
    for (let k = 0; k < 10; k++) {
      const xx = x - Math.floor(k / 5);
      ctx.fillStyle = INK.paper;
      ctx.fillRect((xx + 1) * scale, (y + k) * scale, scale, scale);
      ctx.fillStyle = INK.ink;
      ctx.fillRect(xx * scale, (y + k) * scale, scale, scale);
    }
  }
}
