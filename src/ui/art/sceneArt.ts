/**
 * 用意された場面の絵（assets/scenes/、512×288の白黒の線画）を、緑の4段階で組み立てる。
 * 白黒の細かい点を2×2マスずつまとめて、256×144の大きなドットと中間の緑に置き換える。
 * 時間帯と停電の暗さは網点で、大規模火災は遠くの炎、道の封鎖は手前の車止めで重ねる。
 * 組み立てた絵は使い回し、毎コマ描くのは雨だけにする。
 */
import { Rng } from '../../core/rng';
import { INDOOR_SCENES } from '../../core/scenes';
import { hasScene, overlayImage, sceneImage, sceneToDraw } from './images';
import { INK, RED, TONE_RGB } from './ink';
import type { SceneOpts } from './scenes';
import { SCENE_STANDIN } from './standin';

export const ART_W = 512;
export const ART_H = 288;


/** 1マスの色。0＝紙、1＝インク、2＝差し色 */
export type Cells = Uint8Array;

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);

/**
 * 白黒のマスを2×2ずつまとめて、4段階にする（返すのは半分の大きさの段階の番号）。
 * minRed は、赤にするのに要る赤いマスの数。
 * plain は暗さの網点を打つ前のマス。網点で黒くしたところは、線より1段明るい「濃い緑」に寄せて、線と見分けられるようにする
 */
export function blockTones(cells: Cells, plain: Cells, w: number, h: number, minRed = 2): Uint8Array {
  const W = w >> 1;
  const out = new Uint8Array(W * (h >> 1));
  for (let y = 0; y < h >> 1; y++)
    for (let x = 0; x < W; x++) {
      let light = 0;
      let red = 0;
      for (let k = 0; k < 4; k++) {
        const i = (y * 2 + (k >> 1)) * w + x * 2 + (k & 1);
        const v = cells[i] ?? 0;
        if (v === 2) red++;
        else if (v === 0) light++;
        else if (plain[i] === 0) light += 0.3;
      }
      const v = light / 4;
      out[y * W + x] = red >= minRed ? RED : v > 0.8 ? 0 : v >= 0.5 ? 1 : v >= 0.2 ? 2 : 3;
    }
  return out;
}

/** 物語の挿絵（ev_○○）は、感染者の小さな赤い目が消えないように、赤い点が1つでもあれば赤にする */
export const redNeeded = (sceneId: string): number => (sceneId.startsWith('ev_') ? 1 : 2);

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

/** 夜の絵がまだ届いていない新しい場面：昼の絵を暗くする（外は toneFor がもう暗くしている） */
export const dimDay = (sceneId: string, period: SceneOpts['period'], hasNight: boolean): Tone =>
  period === '夜' && !hasNight && sceneId in SCENE_STANDIN ? { top: 0.45, bottom: 0.2 } : null;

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
  highway: [165, 84, 0.3],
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
  checkpoint: [300, 85],
  yukiehouse: [430, 95],
};

type Box = readonly [x: number, y: number, w: number, h: number];
/** 太陽と月の範囲（x・y・幅・高さ）。雨の回は空の色で塗って消す。夜の絵は月 */
export const SKY_BODY: Record<string, Box> = {
  hospital: [100, 27, 26, 27],
  hospital_night: [102, 32, 17, 20],
  bus_night: [43, 2, 22, 26],
  city_panorama_night: [375, 7, 18, 23],
  escape_road_night: [337, 7, 22, 31],
  farm_night: [381, 4, 15, 26],
  industrial_night: [440, 11, 11, 22],
  oldhouse_night: [266, 4, 21, 23],
  platform_night: [424, 11, 11, 17],
  residential_night: [119, 20, 19, 25],
  school_night: [417, 12, 22, 26],
  escape_road: [300, 80, 17, 13],
  ev_garage_end_car: [134, 13, 14, 19],
  ev_school_end_bro: [317, 59, 20, 11],
  ev_river_end_tome: [130, 0, 382, 48],
};
/** 範囲の上のふちで多いほうの色。そこの空の色とみなす（1が黒） */
export function skyAround(cells: Cells, w: number, sceneId: string): 0 | 1 {
  const box = SKY_BODY[sceneId];
  if (!box) return 0;
  let n = 0;
  for (let x = box[0]; x < box[0] + box[2]; x++) n += cells[box[1] * w + x] === 1 ? 1 : 0;
  return n * 2 > box[2] ? 1 : 0;
}
export function hideSkyBody(cells: Cells, w: number, sceneId: string, sky: 0 | 1): void {
  fillBox(cells, w, SKY_BODY[sceneId], sky);
}
function fillBox(cells: Cells, w: number, box: Box | undefined, sky: 0 | 1): void {
  if (!box) return;
  for (let y = box[1]; y < box[1] + box[3]; y++) cells.fill(sky, y * w + box[0], y * w + box[0] + box[2]);
}

/** 停電でも明かりが残る夜の絵（病院の非常灯と、地下の非常用電源室） */
const OWN_POWER: ReadonlySet<string> = new Set(['hospital_night', 'powerroom_night']);

/** 停電でも消さない明かり：駅ビルの、発電機でともる窓（場所の説明文とそろえる） */
const KEEP_LIT: Record<string, Box> = { station_night: [93, 128, 54, 52] };
/** 電灯のまわりに粒で描かれた光の範囲（停電の夜は塗りつぶす） */
const GLOW: Record<string, Box> = { safehouse_03_night: [260, 47, 57, 44] };

/**
 * 停電の夜：夜の絵から明かりを消す。白く塗られた面（窓・自動販売機・電灯）の内側を黒くし、輪郭の線は残す。
 * keep の範囲（月と、発電機でともる窓）は消さない。
 */
export function lightsOut(cells: Cells, w: number, h: number, keep: readonly Box[] = []): Cells {
  const out = cells.slice();
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      if (keep.some((b) => x >= b[0] && x < b[0] + b[2] && y >= b[1] && y < b[1] + b[3])) continue;
      let lit = true;
      for (let dy = -1; dy <= 1 && lit; dy++) for (let dx = -1; dx <= 1; dx++) if (cells[(y + dy) * w + x + dx] !== 0) lit = false;
      if (lit) out[y * w + x] = 1;
    }
  }
  return out;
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

function toCells(d: Uint8ClampedArray): Cells {
  const cells: Cells = new Uint8Array(ART_W * ART_H);
  for (let i = 0; i < cells.length; i++) cells[i] = cellAt(d, i * 4) ?? 0;
  return cells;
}

/** 重ね絵の中身が入っている範囲（炎の絵は、上下左右に余白がある） */
const FIRE_BOX = { x: 20, w: 488, h: 214 };

function addFire(out: Cells, base: Cells, free: boolean, at: [x: number, y: number, scale?: number], img: HTMLImageElement): void {
  const k = at[2] ?? 0.5;
  const w = Math.round(ART_W * k);
  const h = Math.round(ART_H * k);
  const d = pixels(img, w, h);
  if (!d) return;
  const box = { x: Math.round(FIRE_BOX.x * k), w: Math.floor(FIRE_BOX.w * k), h: Math.floor(FIRE_BOX.h * k) };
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
      const v = cellAt(d, (y * w + x + box.x) * 4);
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
export function sceneArt(want: string, o: ArtOpts): { cv: HTMLCanvasElement; dark: boolean } | null {
  const scene = sceneToDraw(want);
  // 夜の絵（○○_night）が用意されていれば、夜はそちらを使う
  const sceneId = o.period === '夜' && hasScene(`${scene}_night`) ? `${scene}_night` : scene;
  const img = sceneImage(sceneId);
  if (!img) return null;
  const fireAt = o.fire ? (FIRE_AT[sceneId] ?? FIRE_AT[scene]) : undefined;
  // 昼と同じ構図の夜の絵では、昼の絵で空の範囲を調べて、炎を山や建物の向こうに出す
  const clip = fireAt && sceneId !== scene && !FIRE_AT[sceneId] ? sceneImage(scene) : null;
  const fire = fireAt && (clip || FIRE_AT[sceneId]) ? overlayImage('fire') : null;
  const unlit = o.blackout && sceneId !== scene && !OWN_POWER.has(sceneId);
  const block = o.blockade ? overlayImage('blockade') : null;
  const tone = toneFor(sceneId, o.period, o.blackout) ?? dimDay(scene, o.period, sceneId !== scene);
  const key = [sceneId, tone ? `${tone.top}-${tone.bottom}` : '', fire ? 'f' : '', block ? 'b' : '', o.rainy && SKY_BODY[sceneId] ? 'r' : '', unlit ? 'd' : ''].join('|');
  const hit = cache.get(key);
  if (hit) return hit;
  const d = pixels(img, ART_W, ART_H);
  const cv = document.createElement('canvas');
  cv.width = ART_W;
  cv.height = ART_H;
  const g = cv.getContext('2d');
  if (!d || !g) return null;
  let base = toCells(d);
  const dark = isDark(base);
  if (o.rainy) hideSkyBody(base, ART_W, sceneId, skyAround(base, ART_W, sceneId));
  if (unlit) {
    base = lightsOut(base, ART_W, ART_H, [o.rainy ? undefined : SKY_BODY[sceneId], KEEP_LIT[sceneId]].filter((b) => b !== undefined));
    fillBox(base, ART_W, GLOW[sceneId], 1);
  }
  const out = (dark ? base : applyTone(base, ART_W, ART_H, tone)).slice();
  const day = clip ? pixels(clip, ART_W, ART_H) : null;
  if (fire && fireAt) addFire(out, day ? toCells(day) : base, (dark && !day) || scene === 'city_panorama', fireAt, fire);
  if (block) {
    const bd = pixels(block, ART_W, ART_H);
    if (bd)
      for (let i = 0; i < out.length; i++) {
        const v = cellAt(bd, i * 4);
        if (v !== null) out[i] = v;
      }
  }
  const image = g.createImageData(ART_W, ART_H);
  const tones = blockTones(out, base, ART_W, ART_H, redNeeded(sceneId));
  for (let i = 0; i < out.length; i++) {
    const col = TONE_RGB[tones[(i / ART_W >> 1) * (ART_W >> 1) + ((i % ART_W) >> 1)] ?? 3] ?? TONE_RGB[3];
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
