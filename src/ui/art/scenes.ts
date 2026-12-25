/**
 * 場面のドット絵（256×144、本作オリジナル）。すべてコードで描く。
 * 差分：時間帯（空の色）、停電（窓の明かり）、雨。
 */
import { INDOOR_SCENES } from '../../core/scenes';
import { SCENE_STANDIN } from './standin';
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

// ---------------------------------------------------------------- P2で追加した場面

function mountains(p: Painter, top: number, bottom: number): void {
  for (let x = 0; x < W; x++) {
    const h = Math.round(8 + 6 * Math.sin(x / 23) + 4 * Math.sin(x / 9 + 1));
    p.rect(x, top + 14 - h, 1, bottom - (top + 14 - h), PAL.mtnFar);
    const h2 = Math.round(4 + 5 * Math.sin(x / 31 + 2));
    p.rect(x, top + 20 - h2, 1, bottom - (top + 20 - h2), PAL.mtnNear);
  }
}

function car(p: Painter, x: number, y: number, w: number, body: string, light: string): void {
  p.rect(x, y, w, 10, body);
  p.rect(x, y, w, 1, light);
  p.rect(x + Math.floor(w * 0.2), y - 7, Math.floor(w * 0.6), 7, body);
  p.rect(x + Math.floor(w * 0.24), y - 5, Math.floor(w * 0.52), 4, PAL.glass);
  p.rect(x + 3, y + 8, 7, 4, PAL.tire);
  p.rect(x + w - 10, y + 8, 7, 4, PAL.tire);
}

/** 病院：夜の総合病院。非常灯だけがともる */
function hospital(p: Painter, o: SceneOpts): void {
  sky(p, o, 96);
  mountains(p, 40, 96);
  // 本館
  p.rect(40, 20, 176, 80, PAL.wall);
  p.rect(40, 20, 176, 2, PAL.wallLight);
  for (let row = 0; row < 6; row++) {
    for (let col = 0; col < 11; col++) {
      const on = (!o.blackout && (row * 11 + col) % 13 === 4) || (row === 5 && col === 5);
      p.rect(48 + col * 15, 28 + row * 11, 9, 6, on ? PAL.windowDim : PAL.night);
    }
  }
  // 屋上の看板（十字）
  p.rect(116, 8, 24, 12, PAL.wallDark);
  p.rect(126, 9, 4, 10, PAL.paper);
  p.rect(121, 12, 14, 4, PAL.paper);
  // 玄関のひさしと救急車
  p.rect(96, 88, 64, 4, PAL.wallLight);
  p.rect(108, 92, 40, 12, PAL.glass);
  p.rect(0, 104, W, 40, PAL.road);
  p.dither(0, 104, W, 2, PAL.ground);
  car(p, 168, 112, 56, '#9a9c92', '#c4c6ba');
  p.rect(186, 103, 8, 2, o.frame % 30 < 15 ? PAL.lamp : PAL.grey);
  // 倒れたストレッチャー
  p.rect(40, 124, 34, 3, PAL.grey);
  p.line(44, 127, 40, 134, PAL.grey);
  p.line(70, 127, 74, 134, PAL.grey);
  p.rect(46, 121, 20, 3, PAL.paper);
}

/** 病棟の廊下：奥まで続く床と、壁際のベッド */
function ward(p: Painter, o: SceneOpts): void {
  p.rect(0, 0, W, H, '#2a2e2b');
  const vx = 128;
  const vy = 64;
  for (let y = vy; y < H; y++) {
    const k = (y - vy) / (H - vy);
    const half = Math.round(14 + k * 120);
    p.rect(vx - half, y, half * 2, 1, (y & 4) === 0 ? '#3a3f3b' : '#363b37');
  }
  for (let y = 0; y < vy - 8; y++) {
    const k = (vy - 8 - y) / (vy - 8);
    const half = Math.round(14 + k * 120);
    p.rect(vx - half, y, half * 2, 1, '#222624');
  }
  // 天井の照明（停電なら非常灯だけ）
  for (let i = 0; i < 4; i++) {
    const k = i / 4;
    const half = Math.round(6 + k * 30);
    const y = Math.round(vy - 12 - k * 40);
    p.rect(vx - half, y, half * 2, 2, o.blackout ? PAL.wallDark : PAL.lamp);
  }
  p.rect(vx - 6, vy - 14, 12, 5, o.frame % 50 < 40 ? '#5a6e58' : PAL.wallDark);
  // 左右のドアとベッド
  for (let side = -1; side <= 1; side += 2) {
    for (let i = 0; i < 3; i++) {
      const k = (i + 1) / 4;
      const x = vx + side * Math.round(20 + k * 90);
      const top = Math.round(vy - 10 - k * 40);
      const h = Math.round(20 + k * 60);
      p.rect(x - (side < 0 ? 8 : 0), top, Math.round(8 + k * 8), h, PAL.woodDark);
    }
  }
  p.rect(14, 104, 70, 12, PAL.paper);
  p.rect(14, 116, 70, 3, PAL.grey);
  p.rect(16, 119, 2, 16, PAL.grey);
  p.rect(80, 119, 2, 16, PAL.grey);
  p.rect(18, 100, 16, 6, '#d0ccbc');
  // 点滴スタンド
  p.rect(200, 70, 2, 66, PAL.grey);
  p.rect(194, 70, 14, 2, PAL.grey);
  p.rect(204, 72, 6, 10, PAL.glass);
  p.rect(194, 134, 14, 2, PAL.grey);
}

/** 地下の電源室：発電機と配管 */
function powerroom(p: Painter, o: SceneOpts): void {
  p.rect(0, 0, W, H, '#1e2220');
  p.dither(0, 0, W, 96, '#242826');
  // 配管
  for (let i = 0; i < 3; i++) p.rect(0, 12 + i * 8, W, 3, i === 1 ? '#5a5f58' : '#4a4f4a');
  p.rect(60, 12, 3, 60, '#4a4f4a');
  p.rect(200, 20, 3, 50, '#5a5f58');
  // 発電機
  p.rect(70, 58, 110, 44, '#3f4642');
  p.rect(70, 58, 110, 2, '#5a625c');
  for (let x = 80; x < 170; x += 6) p.rect(x, 66, 3, 20, '#2a2f2c');
  p.rect(150, 90, 20, 8, PAL.black);
  const run = !o.blackout && o.frame % 20 < 10;
  p.rect(160, 62, 6, 4, run ? PAL.lamp : PAL.grey);
  // バッテリーの棚
  p.rect(196, 74, 52, 3, PAL.wood);
  p.rect(196, 100, 52, 3, PAL.wood);
  for (let i = 0; i < 4; i++) {
    p.rect(198 + i * 12, 82, 10, 18, '#2e3330');
    p.rect(200 + i * 12, 80, 2, 2, PAL.grey);
    p.rect(204 + i * 12, 80, 2, 2, PAL.grey);
  }
  // 床と水たまり
  p.rect(0, 102, W, 42, '#2a2d2b');
  p.ctx.globalAlpha = 0.5;
  p.rect(20, 120, 60, 4, PAL.sky3);
  p.ctx.globalAlpha = 1;
  // 非常灯
  p.rect(16, 40, 14, 6, '#5a6e58');
}

/** 配送センター：高い棚と段ボール */
function depot(p: Painter, o: SceneOpts): void {
  p.rect(0, 0, W, H, '#232624');
  p.rect(0, 0, W, 10, '#1a1d1c');
  for (let x = 10; x < W; x += 40) p.rect(x, 0, 2, 10, PAL.grey);
  const on = !o.blackout && o.frame % 60 > 4;
  p.rect(60, 12, 50, 2, on ? PAL.lamp : PAL.grey);
  p.rect(150, 12, 50, 2, on ? PAL.lamp : PAL.grey);
  // 棚（3列）
  for (const sx of [8, 96, 184]) {
    p.rect(sx, 20, 3, 92, PAL.grey);
    p.rect(sx + 61, 20, 3, 92, PAL.grey);
    for (let k = 0; k < 4; k++) {
      const y = 30 + k * 22;
      p.rect(sx, y, 64, 3, '#6a5c44');
      for (let b = 0; b < 4; b++) {
        if ((sx + k * 3 + b) % 5 === 0) continue;
        p.rect(sx + 4 + b * 15, y - 12, 13, 12, b % 2 ? '#8a7a5a' : '#7a6a4c');
        p.rect(sx + 4 + b * 15, y - 7, 13, 1, '#5a4c36');
      }
    }
  }
  // 床
  p.rect(0, 112, W, 32, '#2e312f');
  p.rect(0, 112, W, 1, '#3c3f3c');
  // 落ちた箱と伝票
  p.rect(120, 124, 22, 14, '#8a7a5a');
  p.rect(124, 128, 10, 4, PAL.paper);
  p.rect(150, 132, 8, 4, PAL.paper);
  // コンベア
  p.rect(10, 120, 90, 6, '#3f4642');
  for (let x = 12; x < 100; x += 6) p.rect(x, 126, 3, 3, PAL.black);
}

/** 横倒しのバス */
function bus(p: Painter, o: SceneOpts): void {
  sky(p, o, 80);
  mountains(p, 36, 80);
  p.rect(0, 80, W, 64, PAL.road);
  p.dither(0, 80, W, 2, PAL.ground);
  for (let x = 0; x < W; x += 24) p.rect(x, 112, 12, 2, PAL.roadLine);
  // 車体（横倒し：屋根がこちら向き）
  const x = 30;
  const y = 66;
  p.rect(x, y, 190, 42, '#55605a');
  p.rect(x, y, 190, 2, '#76817a');
  p.rect(x, y + 20, 190, 3, '#3f4844');
  // 上を向いた窓の列
  for (let i = 0; i < 9; i++) p.rect(x + 8 + i * 20, y + 4, 14, 12, i === 3 ? PAL.black : PAL.glass);
  p.line(x + 72, y + 4, x + 80, y + 15, PAL.grey);
  // 車輪（こちらから見える底面）
  p.rect(x + 20, y + 30, 20, 12, PAL.tire);
  p.rect(x + 150, y + 30, 20, 12, PAL.tire);
  p.rect(x + 26, y + 34, 8, 4, PAL.grey);
  p.rect(x + 156, y + 34, 8, 4, PAL.grey);
  // 行き先表示
  p.rect(x + 186, y + 6, 4, 18, PAL.black);
  p.rect(x + 187, y + 8, 2, 14, o.blackout ? PAL.wallDark : PAL.windowDim);
  // 散らばったガラス
  for (let i = 0; i < 12; i++) p.px(60 + ((i * 37) % 150), 116 + ((i * 13) % 20), PAL.grey);
}

/** 幹線道路：止まった車の列と案内標識 */
function highway(p: Painter, o: SceneOpts): void {
  sky(p, o, 74);
  mountains(p, 30, 74);
  // 道路（遠近）
  const vx = 128;
  for (let y = 74; y < H; y++) {
    const k = (y - 74) / (H - 74);
    const half = Math.round(10 + k * 150);
    p.rect(vx - half, y, half * 2, 1, PAL.road);
    if (y % 6 < 3) p.rect(vx - 1, y, 2, 1, PAL.roadLine);
  }
  p.rect(0, 74, W, 1, PAL.ground);
  // ガードレール
  for (let y = 76; y < H; y += 1) {
    const k = (y - 74) / (H - 74);
    const x = vx + Math.round(10 + k * 150);
    p.px(x, y, PAL.grey);
    p.px(W - x, y, PAL.grey);
  }
  // 案内標識
  p.rect(60, 30, 2, 44, PAL.grey);
  p.rect(194, 30, 2, 44, PAL.grey);
  p.rect(60, 26, 136, 2, PAL.grey);
  p.rect(84, 34, 88, 18, PAL.green);
  p.rect(88, 38, 30, 2, PAL.paper);
  p.rect(88, 44, 50, 2, PAL.paper);
  p.rect(150, 38, 16, 8, PAL.paper);
  // 止まった車
  car(p, 98, 84, 24, PAL.car, PAL.carLight);
  car(p, 134, 86, 26, '#4c5653', '#6a7470');
  car(p, 60, 100, 40, PAL.carShade, PAL.car);
  car(p, 160, 106, 46, '#4c5653', '#6a7470');
  car(p, 20, 124, 60, PAL.car, PAL.carLight);
  // ドアが開いたまま
  p.rect(206, 100, 3, 14, '#6a7470');
}

/** ガソリンスタンド：屋根、給油機、洗車機 */
function gasstation(p: Painter, o: SceneOpts): void {
  sky(p, o, 84);
  mountains(p, 40, 84);
  p.rect(0, 84, W, 60, PAL.road);
  p.dither(0, 84, W, 2, PAL.ground);
  // 屋根
  p.rect(20, 34, 170, 10, PAL.wallLight);
  p.rect(20, 34, 170, 2, PAL.paper);
  p.rect(20, 44, 170, 2, PAL.wallDark);
  p.rect(40, 46, 6, 54, PAL.grey);
  p.rect(160, 46, 6, 54, PAL.grey);
  const on = !o.blackout;
  if (on) for (let x = 30; x < 180; x += 30) p.rect(x, 46, 14, 2, PAL.lamp);
  // 給油機
  for (const x of [70, 116]) {
    p.rect(x, 70, 18, 30, '#5a625c');
    p.rect(x + 3, 74, 12, 8, on ? PAL.windowDim : PAL.night);
    p.rect(x + 18, 80, 4, 2, PAL.black);
    p.line(x + 21, 82, x + 26, 100, PAL.black);
  }
  // 洗車機
  p.rect(200, 50, 50, 54, '#3f4642');
  p.rect(204, 54, 42, 50, '#232826');
  for (let y = 58; y < 100; y += 6) p.rect(206, y, 38, 2, '#4b5f52');
  // 立ち尽くす人影の列（群れ）
  for (let i = 0; i < 9; i++) {
    const x = 16 + i * 22 + (i % 2) * 4;
    const y = 112 + (i % 3) * 4;
    p.rect(x, y - 16, 6, 16, PAL.black);
    p.rect(x + 1, y - 21, 4, 5, PAL.black);
  }
}

/** 郊外道路：盆地を出る峠道。車列の先に空が白む */
function escapeRoad(p: Painter, o: SceneOpts): void {
  sky(p, { ...o, period: o.period === '夜' ? '朝' : o.period }, 80);
  mountains(p, 34, 80);
  p.rect(0, 80, W, 64, PAL.ground);
  const vx = 150;
  for (let y = 80; y < H; y++) {
    const k = (y - 80) / (H - 80);
    const cx = Math.round(vx - k * 60);
    const half = Math.round(6 + k * 90);
    p.rect(cx - half, y, half * 2, 1, PAL.road);
    if (y % 7 < 3) p.px(cx, y, PAL.roadLine);
  }
  // 乗り捨てられた車列
  car(p, 132, 88, 20, PAL.carShade, PAL.car);
  car(p, 112, 98, 28, '#4c5653', '#6a7470');
  car(p, 150, 104, 30, PAL.car, PAL.carLight);
  // 手前：こちらのワゴン車のボンネット
  p.rect(0, 128, W, 16, '#4c5653');
  p.rect(0, 128, W, 2, '#6a7470');
  p.rect(30, 132, 40, 4, PAL.lamp);
  p.rect(186, 132, 40, 4, PAL.lamp);
}

/** 北橋：川を渡る長い橋 */
function escapeBridge(p: Painter, o: SceneOpts): void {
  sky(p, o, 70);
  mountains(p, 28, 70);
  // 川
  p.rect(0, 70, W, 74, '#1f2a28');
  for (let y = 74; y < H; y += 5) p.dither(0, y, W, 1, PAL.sky3, y);
  // 橋のトラス
  p.rect(0, 92, W, 8, PAL.wallLight);
  p.rect(0, 100, W, 3, PAL.wallDark);
  for (let x = -20; x < W; x += 40) {
    p.line(x, 92, x + 20, 52, PAL.grey);
    p.line(x + 20, 52, x + 40, 92, PAL.grey);
  }
  p.rect(0, 52, W, 2, PAL.grey);
  // 橋脚
  for (const x of [40, 200]) p.rect(x, 103, 10, 41, PAL.wallDark);
  // 橋の上の群れ
  for (let i = 0; i < 14; i++) {
    const x = 70 + i * 9 + ((i * 5) % 4);
    p.rect(x, 80 + (i % 2), 4, 12, PAL.black);
    p.rect(x + 1, 76 + (i % 2), 2, 4, PAL.black);
  }
  // 手前の車の窓枠（金網）
  p.rect(0, 0, W, 6, PAL.black);
  p.rect(0, 138, W, 6, PAL.black);
}

/** 駅前ロータリー：駅ビル（窓が一つだけ灯る）、止まったバスとタクシー */
function station(p: Painter, o: SceneOpts): void {
  sky(p, o, 64);
  // 駅ビル
  p.rect(60, 12, 136, 64, PAL.wall);
  p.rect(60, 12, 136, 2, PAL.wallLight);
  for (let r = 0; r < 4; r++) {
    for (let i = 0; i < 9; i++) {
      const wx = 66 + i * 14;
      const wy = 18 + r * 11;
      // 籠城している窓（4階の端）だけは、停電でも発電機で灯る
      const keep = r === 0 && i === 6;
      p.rect(wx, wy, 9, 6, keep ? (o.frame % 90 < 84 ? PAL.window : PAL.windowDim) : lit(o, r * 9 + i) ? PAL.windowDim : PAL.night);
    }
  }
  // 駅名の看板（文字は描かない）
  p.rect(96, 62, 64, 8, PAL.sign);
  p.rect(100, 65, 56, 2, o.blackout ? PAL.wallDark : PAL.signText);
  // 入口
  p.rect(108, 70, 40, 6, PAL.black);
  // 庇とロータリー
  p.rect(0, 76, W, 68, PAL.road);
  p.rect(0, 76, W, 2, PAL.roadLine);
  for (let x = 0; x < W; x += 16) p.rect(x, 108, 8, 1, PAL.roadLine);
  // 円形の植えこみ
  p.rect(100, 92, 56, 8, PAL.green);
  p.rect(108, 88, 40, 4, PAL.greenLight);
  // 止まった路線バス（左）
  p.rect(6, 86, 78, 30, PAL.wallLight);
  p.rect(6, 86, 78, 2, PAL.grey);
  for (let i = 0; i < 6; i++) p.rect(10 + i * 12, 92, 9, 8, PAL.glass);
  p.rect(6, 104, 78, 3, PAL.shutterLine);
  p.rect(14, 114, 10, 6, PAL.tire);
  p.rect(64, 114, 10, 6, PAL.tire);
  // タクシー（右）
  p.rect(184, 108, 50, 14, PAL.carShade);
  p.rect(192, 100, 32, 9, PAL.car);
  p.rect(196, 102, 10, 5, PAL.glass);
  p.rect(209, 102, 11, 5, PAL.glass);
  p.rect(204, 97, 8, 3, PAL.signText);
  p.rect(188, 120, 8, 5, PAL.tire);
  p.rect(222, 120, 8, 5, PAL.tire);
  // 散らばった鞄
  p.rect(150, 128, 8, 5, PAL.black);
  p.rect(92, 134, 6, 4, PAL.woodDark);
}

/** 駅のコンコースと改札 */
function concourse(p: Painter, o: SceneOpts): void {
  p.rect(0, 0, W, H, '#262a28');
  // 天井と照明
  p.rect(0, 0, W, 22, '#1c201e');
  for (let i = 0; i < 6; i++) p.rect(12 + i * 42, 16, 24, 2, o.blackout ? PAL.wallDark : PAL.lamp);
  // 発車案内の電光板（消えている）
  p.rect(70, 26, 116, 18, PAL.black);
  for (let i = 0; i < 3; i++) p.rect(74, 29 + i * 5, 108, 2, o.blackout ? '#1a1d1c' : PAL.windowDim);
  // 奥の壁とホームへの階段
  p.rect(0, 44, W, 40, PAL.wall);
  p.rect(20, 52, 40, 32, PAL.black);
  for (let i = 0; i < 6; i++) p.rect(20 + i * 2, 54 + i * 5, 40 - i * 4, 1, PAL.shutterLine);
  p.rect(196, 52, 40, 32, PAL.black);
  for (let i = 0; i < 6; i++) p.rect(196 + i * 2, 54 + i * 5, 40 - i * 4, 1, PAL.shutterLine);
  // 床
  p.rect(0, 84, W, 60, '#2e3330');
  for (let y = 88; y < H; y += 8) p.rect(0, y, W, 1, '#272b29');
  // 改札機の列
  for (let i = 0; i < 6; i++) {
    const x = 34 + i * 34;
    p.rect(x, 80, 10, 30, PAL.grey);
    p.rect(x, 80, 10, 2, PAL.paper);
    p.rect(x + 2, 86, 6, 3, i === 2 && !o.blackout && o.frame % 40 < 20 ? PAL.window : PAL.wallDark);
    p.rect(x + 10, 92, 14, 2, PAL.wallLight);
  }
  // 駅員の窓口
  p.rect(222, 64, 34, 46, PAL.wallLight);
  p.rect(226, 70, 26, 16, PAL.glass);
  // 落ちた切符
  p.px(120, 126, PAL.paper);
  p.px(128, 131, PAL.paper);
  p.px(84, 122, PAL.paper);
}

/** 駅のホーム：屋根の柱、線路、終電を待つ人の影 */
function platform(p: Painter, o: SceneOpts): void {
  sky(p, o, 40);
  // 屋根
  p.rect(0, 0, W, 16, '#1c201e');
  p.rect(0, 16, W, 2, PAL.grey);
  for (let i = 0; i < 5; i++) p.rect(20 + i * 56, 18, 3, 74, PAL.wallLight);
  for (let i = 0; i < 4; i++) p.rect(36 + i * 56, 12, 18, 3, o.blackout ? PAL.wallDark : PAL.lamp);
  // 向かいのホームと山
  p.rect(0, 40, W, 12, PAL.mtnFar);
  p.rect(0, 52, W, 8, PAL.wall);
  // 線路
  p.rect(0, 60, W, 26, PAL.ground);
  p.rect(0, 66, W, 1, PAL.grey);
  p.rect(0, 78, W, 1, PAL.grey);
  for (let x = 0; x < W; x += 10) p.rect(x, 64, 4, 18, PAL.woodDark);
  // こちらのホーム
  p.rect(0, 86, W, 58, '#353a36');
  p.rect(0, 86, W, 2, PAL.paper);
  for (let x = 0; x < W; x += 6) p.rect(x, 92, 3, 2, PAL.signText);
  // ホームを埋める人影（遠くの群れ）
  for (let i = 0; i < 26; i++) {
    const x = 6 + ((i * 37) % 244);
    const h = 20 + ((i * 13) % 9);
    const y = 116 + ((i * 7) % 24);
    p.rect(x, y - h, 6, h, i % 3 ? PAL.black : PAL.night);
    p.rect(x + 1, y - h - 4, 4, 4, i % 3 ? PAL.black : PAL.night);
  }
  // 時刻表の看板
  p.rect(112, 22, 32, 14, PAL.sign);
  p.rect(116, 26, 24, 2, PAL.signText);
  p.rect(116, 30, 18, 2, PAL.signText);
}

/** 中学校：校舎、屋上で点滅する光、校庭の朝礼台 */
function school(p: Painter, o: SceneOpts): void {
  sky(p, o, 70);
  // 校舎
  p.rect(30, 22, 196, 52, '#3e4440');
  p.rect(30, 22, 196, 2, PAL.wallLight);
  // 屋上のフェンス
  for (let x = 30; x < 226; x += 3) p.rect(x, 16, 1, 6, PAL.grey);
  p.rect(30, 16, 196, 1, PAL.grey);
  // 屋上の点滅（SOS）
  if (o.frame % 60 < 18 || (o.frame % 60 > 26 && o.frame % 60 < 32)) {
    p.rect(190, 12, 4, 4, PAL.lamp);
    p.dither(186, 8, 12, 12, PAL.lampGlow);
  }
  // 時計
  p.rect(122, 26, 12, 12, PAL.paper);
  p.rect(127, 28, 1, 5, PAL.black);
  p.rect(127, 32, 4, 1, PAL.black);
  // 窓（3階建て）
  for (let r = 0; r < 3; r++) {
    for (let i = 0; i < 11; i++) {
      if (i === 5) continue;
      const wx = 36 + i * 17;
      const wy = 42 + r * 11 - 2;
      p.rect(wx, wy, 13, 7, lit(o, r * 11 + i + 2) ? PAL.windowDim : PAL.glass);
      p.rect(wx + 6, wy, 1, 7, PAL.wallDark);
    }
  }
  // 校庭
  p.rect(0, 74, W, 70, '#3a3630');
  p.dither(0, 74, W, 70, '#332f2a');
  p.rect(0, 74, W, 2, PAL.grey);
  // 白線のトラック
  for (let x = 20; x < 236; x += 4) {
    p.px(x, 104, PAL.paper);
    p.px(x, 132, PAL.paper);
  }
  // 倒れた朝礼台
  p.rect(98, 112, 40, 6, PAL.grey);
  p.line(98, 118, 92, 128, PAL.grey);
  p.line(138, 118, 146, 126, PAL.grey);
  // サッカーゴール
  p.rect(6, 86, 2, 24, PAL.paper);
  p.rect(6, 86, 26, 2, PAL.paper);
  p.rect(30, 86, 2, 24, PAL.paper);
  p.dither(8, 88, 22, 22, PAL.grey);
}

/** 校舎の廊下：教室の引き戸、掲示物、天井のスピーカー */
function corridor(p: Painter, o: SceneOpts): void {
  p.rect(0, 0, W, H, '#2c302d');
  const vx = 150;
  const vy = 66;
  for (let y = vy; y < H; y++) {
    const k = (y - vy) / (H - vy);
    const half = Math.round(12 + k * 150);
    p.rect(vx - half, y, half * 2, 1, (y & 4) === 0 ? '#4a4034' : '#433a30');
  }
  for (let y = 0; y < vy - 10; y++) {
    const k = (vy - 10 - y) / (vy - 10);
    const half = Math.round(12 + k * 150);
    p.rect(vx - half, y, half * 2, 1, '#242826');
  }
  // 右手の窓（外の光）
  for (let i = 0; i < 4; i++) {
    const k = (i + 1) / 5;
    const x = vx + Math.round(16 + k * 110);
    const top = Math.round(vy - 12 - k * 44);
    const h = Math.round(14 + k * 40);
    p.rect(x, top, Math.round(6 + k * 14), h, o.period === '夜' ? PAL.night : PAL.fog);
  }
  // 左手の教室の引き戸と掲示物
  for (let i = 0; i < 4; i++) {
    const k = (i + 1) / 5;
    const x = vx - Math.round(24 + k * 120);
    const top = Math.round(vy - 12 - k * 44);
    const h = Math.round(22 + k * 64);
    p.rect(x - Math.round(10 + k * 10), top, Math.round(10 + k * 10), h, PAL.wood);
    p.rect(x - Math.round(8 + k * 8), top + 3, Math.round(6 + k * 6), Math.round(h / 3), PAL.glass);
    p.rect(x - Math.round(24 + k * 14), top + 4, Math.round(8 + k * 6), Math.round(6 + k * 6), PAL.paper);
  }
  // 天井のスピーカー
  p.rect(vx - 5, 10, 10, 8, PAL.grey);
  p.dither(vx - 4, 11, 8, 6, PAL.black);
  // 床に散らばった上履きと鞄
  p.rect(60, 128, 8, 3, PAL.paper);
  p.rect(186, 120, 7, 3, PAL.paper);
  p.rect(110, 116, 12, 7, PAL.suit);
}

/** 体育館：床のライン、ステージ、積まれたマット */
function gym(p: Painter, o: SceneOpts): void {
  p.rect(0, 0, W, H, '#262a28');
  // 高窓
  for (let i = 0; i < 8; i++) p.rect(10 + i * 31, 8, 20, 10, o.period === '夜' ? PAL.night : PAL.fog);
  // 壁と肋木
  p.rect(0, 20, W, 50, PAL.wall);
  for (let x = 8; x < 60; x += 6) p.rect(x, 26, 2, 44, PAL.wood);
  for (let y = 30; y < 70; y += 6) p.rect(8, y, 52, 1, PAL.wood);
  // ステージ
  p.rect(90, 30, 120, 40, '#1c1a18');
  p.rect(86, 26, 128, 6, PAL.roof);
  p.rect(88, 30, 10, 40, PAL.roofLight);
  p.rect(202, 30, 10, 40, PAL.roofLight);
  p.rect(84, 66, 132, 6, PAL.woodDark);
  // 床
  p.rect(0, 72, W, 72, PAL.wood);
  for (let y = 76; y < H; y += 6) p.rect(0, y, W, 1, PAL.woodDark);
  for (let x = 20; x < 236; x += 3) p.px(x, 110, PAL.signText);
  p.line(128, 80, 128, 140, PAL.signText);
  // 避難の毛布と段ボール
  for (let i = 0; i < 5; i++) {
    p.rect(24 + i * 44, 118 + (i % 2) * 8, 26, 8, i % 2 ? PAL.cardigan : PAL.apron);
  }
  p.rect(224, 90, 22, 16, PAL.sign);
  p.rect(224, 90, 22, 2, PAL.signText);
  // 積まれたマット
  p.rect(150, 86, 40, 6, PAL.green);
  p.rect(150, 92, 40, 6, PAL.greenLight);
}

/** 工業地帯：倉庫の並び、煙突、クレーン、止まったフォークリフト */
function industrial(p: Painter, o: SceneOpts): void {
  sky(p, o, 70);
  // 遠くの煙突とクレーン
  p.rect(196, 8, 8, 62, PAL.wallDark);
  for (let y = 12; y < 66; y += 10) p.rect(196, y, 8, 2, PAL.wall);
  p.rect(30, 14, 3, 56, PAL.wallDark);
  p.rect(30, 14, 60, 3, PAL.wallDark);
  p.line(33, 22, 60, 17, PAL.wallDark);
  p.rect(84, 17, 1, 18, PAL.grey);
  // 倉庫（波板の壁）
  for (let i = 0; i < 3; i++) {
    const x = 4 + i * 86;
    p.rect(x, 34, 78, 46, i === 1 ? '#3a3f3b' : PAL.wall);
    for (let xx = x; xx < x + 78; xx += 3) p.rect(xx, 36, 1, 44, PAL.shutterLine);
    for (let k = 0; k < 10; k++) p.rect(x + k * 4, 34 - Math.min(k, 9 - k), 78 - k * 8 > 0 ? 4 : 0, 1, PAL.roofLight);
    p.rect(x, 30, 78, 4, PAL.roof);
    // シャッター
    p.rect(x + 20, 52, 38, 28, PAL.shutter);
    for (let y = 54; y < 80; y += 3) p.rect(x + 20, y, 38, 1, PAL.shutterLine);
    if (i === 2) p.rect(x + 20, 74, 38, 6, PAL.black);
    // 小窓
    p.rect(x + 6, 42, 8, 5, lit(o, i * 4) ? PAL.windowDim : PAL.night);
    p.rect(x + 64, 42, 8, 5, PAL.night);
  }
  // 構内の道
  p.rect(0, 80, W, 64, PAL.road);
  for (let x = 0; x < W; x += 18) p.rect(x, 110, 10, 2, PAL.signText);
  // フォークリフト
  p.rect(150, 112, 30, 16, PAL.sign);
  p.rect(156, 100, 16, 12, PAL.glass);
  p.rect(180, 96, 2, 32, PAL.grey);
  p.rect(182, 124, 12, 2, PAL.grey);
  p.rect(152, 126, 8, 6, PAL.tire);
  p.rect(170, 126, 8, 6, PAL.tire);
  // ドラム缶と水たまり
  for (let i = 0; i < 3; i++) {
    p.rect(30 + i * 12, 112, 10, 16, i === 1 ? PAL.sign : PAL.wallLight);
    p.rect(30 + i * 12, 116, 10, 1, PAL.black);
  }
  p.dither(70, 132, 60, 6, PAL.glass);
}

/** 整備工場の中：リフト、作業台、壁の工程表 */
function factory(p: Painter, o: SceneOpts): void {
  p.rect(0, 0, W, H, '#262a28');
  // 天井の梁と照明
  for (let x = 0; x < W; x += 32) p.line(x, 0, x + 16, 16, PAL.wallDark);
  p.rect(0, 16, W, 2, PAL.wallDark);
  for (let i = 0; i < 4; i++) p.rect(24 + i * 64, 20, 16, 2, o.blackout ? PAL.wallDark : PAL.lamp);
  // 奥の壁
  p.rect(0, 24, W, 62, PAL.wall);
  // 工程表のホワイトボード
  p.rect(14, 32, 70, 34, PAL.paper);
  for (let r = 0; r < 5; r++) p.rect(18, 36 + r * 6, 62, 1, PAL.grey);
  for (let r = 0; r < 5; r++) p.rect(20 + ((r * 13) % 40), 38 + r * 6, 14, 2, r === 4 ? PAL.black : PAL.wallLight);
  // 工具の壁掛け
  p.rect(178, 30, 66, 40, PAL.woodDark);
  for (let i = 0; i < 8; i++) p.rect(182 + i * 8, 34, 2, 10 + (i % 3) * 6, PAL.grey);
  // 床
  p.rect(0, 86, W, 58, '#30332f');
  for (let y = 90; y < H; y += 9) p.rect(0, y, W, 1, '#2a2d2a');
  p.dither(100, 118, 40, 10, PAL.black);
  // リフトに上がった車
  p.rect(96, 60, 4, 50, PAL.signText);
  p.rect(160, 60, 4, 50, PAL.signText);
  p.rect(92, 72, 76, 4, PAL.grey);
  p.rect(100, 54, 60, 18, PAL.carShade);
  p.rect(108, 46, 40, 10, PAL.car);
  p.rect(112, 48, 14, 6, PAL.glass);
  p.rect(130, 48, 14, 6, PAL.glass);
  p.rect(104, 66, 10, 8, PAL.tire);
  p.rect(146, 66, 10, 8, PAL.tire);
  // 作業台とタイヤの山
  p.rect(190, 96, 54, 6, PAL.wood);
  p.rect(192, 102, 4, 24, PAL.woodDark);
  p.rect(238, 102, 4, 24, PAL.woodDark);
  for (let i = 0; i < 4; i++) p.rect(20, 120 - i * 8, 28, 8, i % 2 ? PAL.tire : '#1a1c1c');
}

/** 河川：堤防の道、濁った川、雨にかすむ北橋 */
function river(p: Painter, o: SceneOpts): void {
  sky(p, o, 52);
  // 遠くの山と北橋
  p.rect(0, 40, W, 12, PAL.mtnFar);
  p.rect(150, 44, 106, 3, PAL.wallDark);
  for (let i = 0; i < 5; i++) p.rect(160 + i * 20, 47, 3, 12, PAL.wallDark);
  p.dither(140, 36, 116, 16, PAL.fog);
  // 川
  p.rect(0, 52, W, 24, '#2a3330');
  for (let i = 0; i < 14; i++) p.rect((i * 37 + o.frame) % W, 56 + (i % 4) * 5, 12, 1, PAL.grey);
  // 堤防の斜面と道
  p.rect(0, 76, W, 20, PAL.green);
  p.dither(0, 76, W, 20, PAL.greenLight);
  p.rect(0, 96, W, 10, PAL.road);
  p.rect(0, 96, W, 1, PAL.roadLine);
  // 手前の農地
  p.rect(0, 106, W, 38, '#2e2a24');
  for (let y = 110; y < H; y += 6) p.rect(0, y, W, 2, '#38332b');
  // 火の見櫓（左）
  p.rect(22, 30, 2, 70, PAL.woodDark);
  p.rect(38, 30, 2, 70, PAL.woodDark);
  p.line(22, 40, 40, 70, PAL.woodDark);
  p.line(40, 40, 22, 70, PAL.woodDark);
  p.rect(18, 24, 26, 6, PAL.roof);
  p.rect(28, 30, 6, 6, PAL.signText);
  // 水門（右手前）
  p.rect(200, 80, 40, 22, PAL.wallLight);
  p.rect(206, 70, 4, 12, PAL.grey);
  p.rect(230, 70, 4, 12, PAL.grey);
  p.rect(204, 68, 32, 3, PAL.grey);
  p.rect(216, 64, 8, 4, PAL.grey);
}

/** 農機具小屋：トタンの小屋、トラクター、燃料のドラム缶 */
function farm(p: Painter, o: SceneOpts): void {
  sky(p, o, 64);
  p.rect(0, 50, W, 14, PAL.mtnNear);
  // 農地
  p.rect(0, 64, W, 80, '#2e2a24');
  for (let y = 68; y < H; y += 7) p.rect(0, y, W, 2, '#38332b');
  // 小屋
  p.rect(60, 30, 120, 70, PAL.wall);
  for (let x = 60; x < 180; x += 4) p.rect(x, 32, 1, 68, PAL.shutterLine);
  for (let i = 0; i < 14; i++) p.rect(54 + i * 2, 30 - i, 132 - i * 4, 1, i === 0 ? PAL.roofLight : PAL.roof);
  p.rect(80, 54, 50, 46, PAL.black);
  p.rect(130, 54, 30, 46, PAL.shutter);
  for (let y = 56; y < 100; y += 3) p.rect(130, y, 30, 1, PAL.shutterLine);
  // 中のトラクター
  p.rect(86, 78, 30, 12, PAL.green);
  p.rect(92, 68, 14, 10, PAL.glass);
  p.rect(84, 86, 12, 12, PAL.tire);
  p.rect(110, 90, 8, 8, PAL.tire);
  // ドラム缶
  for (let i = 0; i < 3; i++) {
    p.rect(188 + i * 14, 84, 12, 18, i === 0 ? PAL.wallLight : PAL.sign);
    p.rect(188 + i * 14, 90, 12, 1, PAL.black);
  }
  // 小屋の窓の明かり（誰かいる）
  p.rect(66, 44, 8, 6, lit(o, 0) ? PAL.window : PAL.night);
  // あぜ道
  p.line(0, 140, 80, 100, PAL.road);
  p.line(1, 140, 81, 100, PAL.road);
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
  hospital,
  ward,
  powerroom,
  depot,
  bus,
  highway,
  gasstation,
  escape_road: escapeRoad,
  escape_bridge: escapeBridge,
  station,
  concourse,
  platform,
  school,
  corridor,
  gym,
  industrial,
  factory,
  river,
  farm,
  // コードで描いた絵がない場面。用意された絵が読めるまでのあいだだけ、近い場面で代わりにする
  pawnshop: photoshop,
  koban: residential,
  library: depot,
  building: corridor,
};

/** 描ける場面のid（データの sceneId がすべてここにあるか、テストで確かめる） */
export const SCENE_IDS = Object.keys(SCENES);

/** 屋内の場面には雨を降らせない */
const INDOOR = INDOOR_SCENES;

export function drawScene(ctx: CanvasRenderingContext2D, sceneId: string, o: SceneOpts): void {
  const p = new Painter(ctx);
  const fn = SCENES[sceneId] ?? SCENES[SCENE_STANDIN[sceneId] ?? ''] ?? residential;
  fn(p, o);
  if (!INDOOR.has(sceneId)) {
    darken(p, o);
    rain(p, o);
  } else if (sceneId === 'shopping') {
    darken(p, o);
    rain(p, { ...o, frame: o.frame }, 14); // アーケードの隙間から少しだけ
  }
}
