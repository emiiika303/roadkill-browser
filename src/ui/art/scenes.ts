/**
 * 場面のドット絵（256×144、本作オリジナル）。すべてコードで描く。
 * 差分：時間帯（空の色）、停電（窓の明かり）、雨。
 */
import { Rng } from '../../core/rng';
import { PAL } from '../palette';

export const W = 256;
export const H = 144;

export interface SceneOpts {
  period: '朝' | '昼' | '夕' | '夜';
  blackout: boolean;
  rain: boolean;
  /** 経過フレーム（雨や明滅のアニメーション用） */
  frame: number;
}

class Painter {
  constructor(readonly ctx: CanvasRenderingContext2D) {}
  rect(x: number, y: number, w: number, h: number, c: string): void {
    this.ctx.fillStyle = c;
    this.ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }
  px(x: number, y: number, c: string): void {
    this.rect(x, y, 1, 1, c);
  }
  dither(x0: number, y0: number, w: number, h: number, c: string, offset = 0): void {
    this.ctx.fillStyle = c;
    for (let y = y0; y < y0 + h; y++) for (let x = x0 + ((y + offset) & 1); x < x0 + w; x += 2) this.ctx.fillRect(x, y, 1, 1);
  }
  line(x0: number, y0: number, x1: number, y1: number, c: string): void {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= n; i++) this.px(Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), c);
  }
}

function sky(p: Painter, o: SceneOpts, bottom: number): void {
  const bands: Record<SceneOpts['period'], [string, string, string]> = {
    朝: ['#3a4542', '#4a5652', '#5b6661'],
    昼: ['#444d4a', '#535c58', '#646c67'],
    夕: ['#2c2a2e', '#4a3a36', '#6b4a3c'],
    夜: [PAL.night, PAL.sky1, PAL.sky2],
  };
  const [a, b, c] = bands[o.period];
  const third = Math.floor(bottom / 3);
  p.rect(0, 0, W, third, a);
  p.rect(0, third, W, third, b);
  p.dither(0, third - 3, W, 3, b);
  p.rect(0, third * 2, W, bottom - third * 2, c);
  p.dither(0, third * 2 - 3, W, 3, c);
}

function lit(o: SceneOpts, seed: number): boolean {
  if (o.blackout) return false;
  if (o.period !== '夜' && o.period !== '夕') return false;
  return seed % 5 === 0;
}

function house(p: Painter, x: number, base: number, w: number, h: number, o: SceneOpts, seed: number): void {
  // 壁と切妻屋根
  p.rect(x, base - h, w, h, PAL.wall);
  p.rect(x, base - h, w, 1, PAL.wallLight);
  const roofH = Math.floor(w / 3);
  for (let i = 0; i < roofH; i++) p.rect(x - 2 + i, base - h - i, w + 4 - i * 2, 1, i === 0 ? PAL.roofLight : PAL.roof);
  // 窓
  for (let i = 0; i < 2; i++) {
    const wx = x + 4 + i * Math.floor(w / 2);
    const on = lit(o, seed + i);
    p.rect(wx, base - h + 5, 6, 5, on ? PAL.window : PAL.night);
    p.rect(wx + 2, base - h + 5, 1, 5, PAL.wallDark);
  }
  // 玄関
  p.rect(x + Math.floor(w / 2) - 3, base - 11, 7, 11, PAL.woodDark);
  p.px(x + Math.floor(w / 2) + 2, base - 6, PAL.grey);
}

function rain(p: Painter, o: SceneOpts, density = 70): void {
  if (!o.rain) return;
  const rng = new Rng(4242);
  for (let i = 0; i < density; i++) {
    const x0 = rng.int(0, W - 1);
    const speed = rng.int(5, 8);
    const y0 = (rng.int(0, H) + o.frame * speed) % (H + 10);
    p.line(x0, y0 - 4, x0 - 1, y0, PAL.rain);
  }
}

function darken(p: Painter, o: SceneOpts): void {
  const a = o.period === '夜' ? (o.blackout ? 0.45 : 0.3) : o.period === '夕' ? 0.12 : 0;
  if (a <= 0) return;
  p.ctx.globalAlpha = a;
  p.rect(0, 0, W, H, PAL.black);
  p.ctx.globalAlpha = 1;
}

function pole(p: Painter, x: number, top: number, bottom: number): void {
  p.rect(x, top, 2, bottom - top, PAL.woodDark);
  p.rect(x - 5, top + 3, 12, 1, PAL.woodDark);
  p.rect(x - 4, top + 7, 10, 1, PAL.woodDark);
}

// ---------------------------------------------------------------- 各場面

function base(p: Painter, o: SceneOpts): void {
  sky(p, o, 70);
  // 遠くの家並み
  for (let i = 0; i < 10; i++) {
    const x = i * 27 - 6;
    const h = 10 + ((i * 7) % 9);
    p.rect(x, 70 - h, 24, h, PAL.townEdge);
    if (lit(o, i * 3)) p.rect(x + 8, 70 - h + 4, 2, 2, PAL.windowDim);
  }
  // フェンス
  p.rect(0, 70, W, 26, '#222826');
  for (let x = 0; x < W; x += 4) p.rect(x, 72, 1, 22, PAL.shutterLine);
  p.rect(0, 72, W, 1, PAL.grey);
  p.rect(0, 93, W, 1, PAL.shutterLine);
  // 駐車場
  p.rect(0, 96, W, 48, PAL.road);
  p.dither(0, 96, W, 2, PAL.ground);
  for (let i = 0; i < 6; i++) p.line(20 + i * 46, 100, 6 + i * 50, 143, PAL.roadLine);
  // 看板
  p.rect(196, 52, 36, 16, PAL.wallLight);
  p.rect(198, 54, 32, 12, PAL.paper);
  p.rect(201, 57, 26, 2, PAL.wallDark);
  p.rect(201, 61, 18, 2, PAL.wallDark);
  p.rect(212, 68, 2, 28, PAL.grey);
  // ワゴン車（ボンネットが開いている）
  const x = 60;
  const y = 104;
  p.rect(x, y, 96, 22, '#4c5653');
  p.rect(x, y, 96, 1, '#6a7470');
  p.rect(x + 4, y - 16, 70, 16, '#4c5653');
  p.rect(x + 4, y - 16, 70, 1, '#6a7470');
  for (let i = 0; i < 4; i++) p.rect(x + 8 + i * 16, y - 13, 13, 9, PAL.glass);
  p.rect(x + 2, y + 9, 92, 1, PAL.wallDark);
  p.rect(x + 14, y + 20, 14, 8, PAL.tire);
  p.rect(x + 18, y + 22, 6, 3, PAL.grey);
  p.rect(x + 68, y + 20, 14, 8, PAL.tire);
  p.rect(x + 72, y + 22, 6, 3, PAL.grey);
  for (let i = 0; i < 18; i++) p.px(x + 78 + i, y - 2 - Math.floor(i * 0.8), '#6a7470');
  p.rect(x + 80, y + 2, 14, 6, PAL.black);
  p.rect(x - 2, y + 28, 100, 1, PAL.black);
  // 地面の水たまり
  p.ctx.globalAlpha = 0.4;
  p.rect(150, 132, 40, 3, PAL.sky3);
  p.rect(30, 138, 26, 2, PAL.sky3);
  p.ctx.globalAlpha = 1;
}

function residential(p: Painter, o: SceneOpts): void {
  sky(p, o, 80);
  // 山
  for (let x = 0; x < W; x++) p.rect(x, 56 + Math.round(Math.sin(x * 0.04) * 6 + Math.pow((x - 128) / 128, 2) * -14), 1, 30, PAL.mtnFar);
  // 家並み
  const houses = [
    [6, 48, 34],
    [60, 52, 40],
    [140, 46, 36],
    [196, 54, 38],
  ];
  houses.forEach(([x, w, h], i) => house(p, x ?? 0, 102, w ?? 40, h ?? 30, o, i * 5 + 5));
  // ブロック塀
  p.rect(0, 92, W, 12, '#3e4440');
  for (let y = 92; y < 104; y += 4) p.rect(0, y, W, 1, PAL.wallDark);
  for (let x = 0; x < W; x += 8) p.rect(x + ((x / 8) % 2) * 4, 92, 1, 12, PAL.wallDark);
  // 道路
  p.rect(0, 104, W, 40, PAL.road);
  p.rect(0, 104, W, 2, PAL.ground);
  for (let x = 8; x < W; x += 28) p.rect(x, 124, 14, 1, PAL.roadLine);
  // 電柱と電線
  pole(p, 46, 40, 106);
  pole(p, 186, 36, 106);
  p.line(41, 43, 181, 39, PAL.black);
  p.line(42, 47, 182, 43, PAL.black);
  // 郵便受けと植木鉢
  p.rect(120, 96, 6, 8, PAL.red);
  p.rect(120, 96, 6, 1, PAL.carRedLight);
  p.rect(230, 98, 6, 6, PAL.wood);
  p.rect(229, 94, 8, 4, PAL.green);
}

function shopping(p: Painter, o: SceneOpts): void {
  // アーケードの奥へ続く通り（一点透視）
  p.rect(0, 0, W, H, '#1c2120');
  const vx = 128;
  const vy = 70;
  // 天井のアーチ
  for (let i = 0; i < 8; i++) {
    const k = i / 8;
    const half = Math.round(16 + k * 124);
    const yy = Math.round(vy - 10 - k * 60);
    p.rect(vx - half, yy, half * 2, 1, PAL.shutterLine);
  }
  p.dither(vx - 30, 30, 60, 24, o.period === '夜' ? PAL.night : PAL.sky3);
  // 両側の店（シャッター）
  for (let side = -1; side <= 1; side += 2) {
    for (let i = 0; i < 4; i++) {
      const k0 = i / 4;
      const k1 = (i + 1) / 4;
      const xa = vx + side * Math.round(18 + k0 * 110);
      const xb = vx + side * Math.round(18 + k1 * 110);
      const top = Math.round(vy - 8 - k1 * 40);
      const bottom = Math.round(vy + 6 + k1 * 60);
      const x = Math.min(xa, xb);
      const w = Math.abs(xb - xa);
      p.rect(x, top, w, bottom - top, i % 2 ? PAL.shutter : '#565c57');
      for (let y = top + 8; y < bottom; y += 3) p.rect(x, y, w, 1, PAL.shutterLine);
      // 看板
      p.rect(x, top, w, 7, PAL.sign);
      if (lit(o, i * 5 + (side > 0 ? 0 : 5)) || (!o.blackout && i === 2 && side < 0)) p.rect(x + 2, top + 2, Math.max(2, w - 4), 2, PAL.signText);
      else p.rect(x + 2, top + 2, Math.max(2, w - 4), 2, PAL.wallDark);
    }
  }
  // 通路
  for (let y = vy + 6; y < H; y++) {
    const k = (y - vy) / (H - vy);
    const half = Math.round(18 + k * 110);
    p.rect(vx - half, y, half * 2, 1, (y & 2) === 0 ? '#2a2e2c' : '#2e3330');
  }
  // 割れた自動ドア（左手前）
  p.rect(8, 64, 26, 70, PAL.glass);
  p.line(10, 70, 30, 110, PAL.grey);
  p.line(20, 64, 14, 130, PAL.grey);
  // 倒れた自転車
  p.line(170, 128, 196, 126, PAL.grey);
  p.rect(166, 124, 8, 8, PAL.black);
  p.rect(192, 122, 8, 8, PAL.black);
}

function oldhouse(p: Painter, o: SceneOpts): void {
  sky(p, o, 84);
  // 母屋
  p.rect(20, 48, 130, 60, PAL.wall);
  for (let i = 0; i < 20; i++) p.rect(14 + i, 48 - i, 142 - i * 2, 1, i < 2 ? PAL.roofLight : PAL.roof);
  p.rect(36, 62, 24, 18, PAL.night);
  p.rect(47, 62, 1, 18, PAL.wood);
  p.rect(36, 70, 24, 1, PAL.wood);
  p.rect(100, 62, 28, 18, lit(o, 0) ? PAL.windowDim : PAL.night);
  p.rect(113, 62, 1, 18, PAL.wood);
  // ガレージ（右）
  p.rect(156, 58, 90, 50, PAL.wallLight);
  p.rect(152, 54, 98, 5, PAL.roof);
  p.rect(166, 66, 70, 42, PAL.shutter);
  for (let y = 68; y < 108; y += 3) p.rect(166, y, 70, 1, PAL.shutterLine);
  p.rect(197, 100, 8, 2, PAL.black);
  // 生け垣
  for (let x = 0; x < 156; x += 6) p.rect(x, 94 + ((x / 6) % 2), 7, 16, (x / 6) % 2 ? PAL.green : '#36473a');
  p.dither(0, 94, 156, 4, PAL.greenLight);
  // 地面
  p.rect(0, 108, W, 36, PAL.road);
  p.rect(156, 108, 90, 36, '#2b2e2b');
}

function livingroom(p: Painter, o: SceneOpts): void {
  // 壁と畳
  p.rect(0, 0, W, 96, '#3a3630');
  p.dither(0, 0, W, 96, '#34302b');
  p.rect(0, 96, W, 48, '#4a4a36');
  for (let x = 0; x < W; x += 64) p.rect(x, 96, 1, 48, '#3a3a2a');
  p.rect(0, 120, W, 1, '#3a3a2a');
  // 仏壇
  p.rect(26, 30, 56, 66, PAL.woodDark);
  p.rect(30, 34, 48, 40, '#1a1410');
  p.rect(44, 40, 20, 26, PAL.paper);
  p.rect(46, 42, 16, 22, '#7a786c');
  p.rect(50, 46, 8, 8, PAL.skinShade);
  p.rect(48, 54, 12, 10, '#4a4848');
  p.rect(36, 78, 36, 4, '#a08a50');
  // カレンダー
  p.rect(124, 20, 30, 38, PAL.paper);
  p.rect(124, 20, 30, 8, PAL.red);
  for (let r = 0; r < 4; r++) for (let col = 0; col < 5; col++) p.rect(127 + col * 5, 31 + r * 6, 3, 3, '#9a968a');
  // ガレージへの扉
  p.rect(190, 18, 46, 78, PAL.wood);
  p.rect(194, 22, 38, 70, PAL.woodDark);
  p.rect(226, 56, 4, 3, PAL.grey);
  // 卓袱台
  p.rect(100, 108, 70, 6, PAL.wood);
  p.rect(108, 114, 4, 14, PAL.woodDark);
  p.rect(158, 114, 4, 14, PAL.woodDark);
  p.rect(126, 104, 10, 4, PAL.paper);
  if (o.period === '夜') {
    p.ctx.globalAlpha = 0.25;
    p.rect(0, 0, W, H, PAL.black);
    p.ctx.globalAlpha = 1;
  }
}

function garage(p: Painter, o: SceneOpts): void {
  p.rect(0, 0, W, H, '#262a28');
  p.dither(0, 0, W, 90, '#2c302d');
  // 蛍光灯（停電していなければ瞬く）
  const on = !o.blackout && o.frame % 40 > 3;
  p.rect(90, 10, 76, 3, on ? PAL.lamp : PAL.grey);
  // 棚と箱
  p.rect(186, 30, 60, 4, PAL.wood);
  p.rect(186, 56, 60, 4, PAL.wood);
  p.rect(190, 18, 18, 12, '#8a7a5a');
  p.rect(192, 22, 14, 2, PAL.red);
  p.rect(214, 44, 24, 12, '#5a5a52');
  p.rect(196, 44, 14, 12, '#6a5c44');
  // 床
  p.rect(0, 100, W, 44, '#2f3230');
  p.ctx.globalAlpha = 0.5;
  p.rect(30, 124, 40, 4, PAL.black);
  p.ctx.globalAlpha = 1;
  // 赤いセダン
  const x = 22;
  const y = 92;
  p.rect(x, y, 150, 22, PAL.carRed);
  p.rect(x, y, 150, 1, PAL.carRedLight);
  p.rect(x + 34, y - 18, 72, 18, PAL.carRed);
  p.rect(x + 34, y - 18, 72, 1, PAL.carRedLight);
  p.rect(x + 40, y - 14, 28, 12, PAL.glass);
  p.rect(x + 72, y - 14, 28, 12, PAL.glass);
  p.rect(x + 2, y + 10, 146, 1, '#5a1e18');
  p.rect(x + 18, y + 18, 18, 10, PAL.tire);
  p.rect(x + 23, y + 21, 8, 4, PAL.grey);
  p.rect(x + 116, y + 18, 18, 10, PAL.tire);
  p.rect(x + 121, y + 21, 8, 4, PAL.grey);
  p.rect(x + 144, y + 4, 6, 4, PAL.lamp);
}

function photoshop(p: Painter, o: SceneOpts): void {
  p.rect(0, 0, W, H, '#30302c');
  p.dither(0, 0, W, 100, '#2a2a26');
  // 壁の写真
  const frames = [
    [20, 18, 26, 20],
    [56, 14, 20, 26],
    [88, 20, 30, 22],
    [184, 16, 24, 30],
    [218, 22, 26, 18],
  ];
  frames.forEach(([x, y, w, h], i) => {
    p.rect(x ?? 0, y ?? 0, w ?? 10, h ?? 10, PAL.woodDark);
    p.rect((x ?? 0) + 2, (y ?? 0) + 2, (w ?? 10) - 4, (h ?? 10) - 4, i % 2 ? '#7a786c' : '#8a8676');
    p.rect((x ?? 0) + 6, (y ?? 0) + 6, 6, 6, '#5a5a50');
  });
  // カウンター
  p.rect(0, 96, W, 48, '#3c3428');
  p.rect(0, 96, W, 3, PAL.wood);
  p.rect(130, 66, 110, 30, PAL.woodDark);
  p.rect(130, 66, 110, 2, PAL.wood);
  // 預かり品の棚
  p.rect(150, 70, 70, 2, PAL.wood);
  for (let i = 0; i < 6; i++) p.rect(154 + i * 11, 74, 8, 12, i === 3 ? PAL.paper : '#8a8676');
  // ガラス戸
  p.rect(16, 52, 40, 92, PAL.glass);
  p.rect(16, 52, 40, 2, PAL.grey);
  p.rect(35, 52, 2, 92, PAL.grey);
  if (o.period === '夜') {
    p.ctx.globalAlpha = 0.2;
    p.rect(0, 0, W, H, PAL.black);
    p.ctx.globalAlpha = 1;
  }
}

/** セーフハウス：ガレージ付きの古い一軒家の居間。奥の戸口からガレージのワゴン車が見える */
function safehouse(p: Painter, o: SceneOpts): void {
  p.rect(0, 0, W, 100, '#33302b');
  p.dither(0, 0, W, 100, '#2d2a26');
  p.rect(0, 96, W, 48, '#3f3a33');
  for (let y = 100; y < H; y += 6) p.rect(0, y, W, 1, '#36322c');
  // 板を打ちつけた窓
  p.rect(18, 16, 64, 46, o.period === '夜' ? PAL.night : PAL.sky3);
  rain(p, { ...o }, 0);
  for (let i = 0; i < 4; i++) p.rect(14, 20 + i * 11, 72, 6, i % 2 ? PAL.wood : '#6a5440');
  for (let i = 0; i < 4; i++) p.rect(20 + i * 18, 22 + i * 11, 2, 2, PAL.grey);
  // テレビ（停電で消える）
  p.rect(104, 52, 52, 30, PAL.woodDark);
  p.rect(108, 30, 44, 26, '#1a1c1b');
  const on = !o.blackout;
  p.rect(111, 33, 38, 20, on ? (o.frame % 6 < 3 ? '#4f6a72' : '#47626a') : '#0f1110');
  if (on) {
    p.rect(114, 36, 14, 8, '#7a2a22');
    p.rect(130, 38, 16, 2, PAL.paper);
    p.rect(130, 42, 12, 2, PAL.paper);
  }
  // ラジオ
  p.rect(140, 74, 14, 8, '#5a5a52');
  p.rect(142, 76, 5, 4, PAL.black);
  // 卓袱台と布団
  p.rect(30, 112, 70, 6, PAL.wood);
  p.rect(36, 118, 4, 12, PAL.woodDark);
  p.rect(90, 118, 4, 12, PAL.woodDark);
  p.rect(46, 106, 12, 6, PAL.paper);
  p.rect(60, 108, 8, 4, '#8a7a5a');
  // ガレージへの戸口とワゴン車の鼻先
  p.rect(176, 14, 70, 90, PAL.woodDark);
  p.rect(180, 18, 62, 86, '#202423');
  p.rect(184, 60, 58, 28, '#4c5653');
  p.rect(184, 60, 58, 1, '#6a7470');
  p.rect(188, 66, 14, 6, PAL.lamp);
  p.rect(226, 66, 12, 6, PAL.lamp);
  p.rect(204, 72, 20, 8, '#2a302e');
  p.rect(184, 88, 58, 2, PAL.black);
  // 床の工具
  p.rect(196, 118, 20, 3, PAL.grey);
  p.rect(150, 126, 10, 6, PAL.red);
  if (o.period === '夜') {
    p.ctx.globalAlpha = o.blackout ? 0.4 : 0.2;
    p.rect(0, 0, W, H, PAL.black);
    p.ctx.globalAlpha = 1;
  }
}

const SCENES: Record<string, (p: Painter, o: SceneOpts) => void> = {
  safehouse,
  base,
  residential,
  shopping,
  oldhouse,
  livingroom,
  garage,
  photoshop,
};

/** 屋内の場面には雨を降らせない */
const INDOOR = new Set(['livingroom', 'garage', 'photoshop', 'shopping', 'safehouse']);

export function drawScene(ctx: CanvasRenderingContext2D, sceneId: string, o: SceneOpts): void {
  const p = new Painter(ctx);
  const fn = SCENES[sceneId] ?? residential;
  fn(p, o);
  if (!INDOOR.has(sceneId)) {
    darken(p, o);
    rain(p, o);
  } else if (sceneId === 'shopping') {
    darken(p, o);
    rain(p, { ...o, frame: o.frame }, 14); // アーケードの隙間から少しだけ
  }
}
