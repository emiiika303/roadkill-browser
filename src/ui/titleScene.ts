import { Rng } from '../core/rng';
import { titleImage } from './art/images';
import { inkify } from './art/ink';
import { PAL } from './palette';

/**
 * タイトル画面の背景（256×144）。用意された絵（assets/title/title.png）があればそれを出す。
 * 絵が読めないときは、コードで描いたドット絵を出す。
 * 盆地の夜の街、止まった車、遠くに立つエコーズの影。
 * 演出用なので、ゲームロジックの乱数とは別の固定シードを使う。
 */
export const SCENE_W = 256;
export const SCENE_H = 144;

const HORIZON = 98;

interface Building {
  x: number;
  w: number;
  h: number;
  windows: { x: number; y: number; flicker: number; dies: number }[];
}

interface Figure {
  x: number;
  y: number;
  phase: number;
}

export class TitleScene {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly stars: { x: number; y: number; p: number }[] = [];
  private readonly farMtn: number[] = [];
  private readonly nearMtn: number[] = [];
  private readonly buildings: Building[] = [];
  private readonly figures: Figure[] = [];
  private readonly noise: Rng;
  private imageDrawn = false;

  constructor(canvas: HTMLCanvasElement) {
    canvas.width = SCENE_W;
    canvas.height = SCENE_H;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D が使えません');
    this.ctx = ctx;
    this.noise = new Rng(20261219);

    const rng = new Rng(330);
    for (let i = 0; i < 46; i++) {
      this.stars.push({ x: rng.int(0, SCENE_W - 1), y: rng.int(2, 52), p: rng.next() * 10 });
    }
    this.farMtn = this.ridge(rng, 58, 18, 0.045);
    this.nearMtn = this.ridge(rng, 74, 14, 0.07);

    let x = 6;
    while (x < SCENE_W - 4) {
      const w = rng.int(6, 16);
      const tall = x > 96 && x < 170;
      const h = rng.int(tall ? 10 : 4, tall ? 26 : 12);
      const windows: Building['windows'] = [];
      for (let wy = HORIZON - h + 2; wy < HORIZON - 1; wy += 3) {
        for (let wx = x + 1; wx < x + w - 1; wx += 3) {
          if (rng.next() < 0.22) {
            windows.push({ x: wx, y: wy, flicker: rng.next() * 100, dies: rng.int(4, 40) });
          }
        }
      }
      this.buildings.push({ x, w, h, windows });
      x += w + rng.int(0, 3);
    }

    this.figures = [
      { x: 138, y: 104, phase: 0 },
      { x: 150, y: 105, phase: 1.7 },
      { x: 121, y: 103, phase: 3.1 },
      { x: 162, y: 107, phase: 4.4 },
    ];
  }

  private ridge(rng: Rng, base: number, amp: number, freq: number): number[] {
    const a = rng.next() * 6;
    const b = rng.next() * 6;
    const out: number[] = [];
    for (let x = 0; x < SCENE_W; x++) {
      // 盆地らしく、両端を高くして中央を低くする
      const bowl = Math.pow(Math.abs(x - SCENE_W / 2) / (SCENE_W / 2), 2) * amp * 1.4;
      const y =
        base -
        bowl -
        Math.sin(x * freq + a) * amp * 0.45 -
        Math.sin(x * freq * 2.7 + b) * amp * 0.2;
      out.push(Math.round(y));
    }
    return out;
  }

  private px(x: number, y: number, c: string): void {
    this.ctx.fillStyle = c;
    this.ctx.fillRect(x, y, 1, 1);
  }

  private rect(x: number, y: number, w: number, h: number, c: string): void {
    this.ctx.fillStyle = c;
    this.ctx.fillRect(x, y, w, h);
  }

  /** 2色のディザ（市松）で帯を塗る */
  private dither(y0: number, y1: number, c: string, offset = 0): void {
    this.ctx.fillStyle = c;
    for (let y = y0; y < y1; y++) {
      for (let x = (y + offset) & 1; x < SCENE_W; x += 2) this.ctx.fillRect(x, y, 1, 1);
    }
  }

  /** t はタイトル表示からの秒数 */
  draw(t: number): void {
    // 用意された絵：止まった1枚の絵なので、一度描けば描き直さない
    const img = titleImage();
    if (img) {
      if (this.imageDrawn) return;
      this.ctx.imageSmoothingEnabled = false;
      this.ctx.clearRect(0, 0, SCENE_W, SCENE_H);
      this.ctx.drawImage(img, 0, 0, SCENE_W, SCENE_H);
      inkify(this.ctx, SCENE_W, SCENE_H, { lo: 0.08, hi: 0.5 });
      this.imageDrawn = true;
      return;
    }
    const frame = Math.floor(t * 12);

    // 空
    this.rect(0, 0, SCENE_W, 30, PAL.night);
    this.rect(0, 30, SCENE_W, 22, PAL.sky1);
    this.dither(26, 30, PAL.sky1);
    this.rect(0, 52, SCENE_W, 20, PAL.sky2);
    this.dither(48, 52, PAL.sky2);
    this.rect(0, 72, SCENE_W, 30, PAL.sky3);
    this.dither(68, 72, PAL.sky3);

    // 星
    for (const s of this.stars) {
      const on = Math.sin(t * 1.3 + s.p) > -0.3;
      if (on && s.y < 60) this.px(s.x, s.y, s.y < 30 ? PAL.grey : PAL.fog);
    }

    // 月
    const mx = 206;
    const my = 22;
    for (let y = -8; y <= 8; y++) {
      for (let x = -8; x <= 8; x++) {
        if (x * x + y * y <= 64) this.px(mx + x, my + y, PAL.moon);
      }
    }
    this.rect(mx - 3, my - 2, 2, 2, PAL.moonShade);
    this.rect(mx + 2, my + 3, 3, 2, PAL.moonShade);
    this.px(mx + 4, my - 4, PAL.moonShade);

    // 山
    for (let x = 0; x < SCENE_W; x++) {
      this.rect(x, this.farMtn[x] ?? HORIZON, 1, HORIZON, PAL.mtnFar);
    }
    for (let x = 0; x < SCENE_W; x++) {
      this.rect(x, this.nearMtn[x] ?? HORIZON, 1, HORIZON, PAL.mtnNear);
    }

    // 電波塔（赤い航空灯が点滅）
    const tx = 58;
    const ty = (this.nearMtn[tx] ?? 80) - 22;
    for (let y = 0; y < 22; y++) {
      const half = Math.floor(y / 6);
      this.px(tx - half, ty + y, PAL.townEdge);
      this.px(tx + half, ty + y, PAL.townEdge);
      if (y % 4 === 0) this.rect(tx - half, ty + y, half * 2 + 1, 1, PAL.townEdge);
    }
    if (frame % 24 < 12) this.px(tx, ty - 1, PAL.red);

    // 街並み。時間とともに窓の明かりが少しずつ消えていく
    const minutes = t / 4;
    for (const b of this.buildings) {
      this.rect(b.x, HORIZON - b.h, b.w, b.h, PAL.town);
      this.rect(b.x, HORIZON - b.h, b.w, 1, PAL.townEdge);
      for (const w of b.windows) {
        if (minutes > w.dies) continue;
        const flick = Math.sin(t * 9 + w.flicker) > 0.94;
        this.px(w.x, w.y, flick ? PAL.windowDim : PAL.window);
      }
    }

    // 地面と道路（遠近）
    this.rect(0, HORIZON, SCENE_W, SCENE_H - HORIZON, PAL.ground);
    const cx = 140;
    for (let y = HORIZON; y < SCENE_H; y++) {
      const k = (y - HORIZON) / (SCENE_H - HORIZON);
      const half = Math.round(4 + k * 96);
      this.rect(cx - half, y, half * 2, 1, PAL.road);
      // 中央線（手前に流れて見えないよう静止させる）
      const seg = Math.floor(Math.pow(k, 0.5) * 9);
      if (seg % 2 === 0 && k > 0.05) {
        const lw = Math.max(1, Math.round(k * 3));
        this.rect(cx - Math.floor(lw / 2), y, lw, 1, PAL.roadLine);
      }
    }

    // 遠くに立つエコーズの影（体をわずかに揺らす）
    for (const f of this.figures) {
      const sway = Math.sin(t * 1.6 + f.phase) > 0.6 ? 1 : 0;
      const c = PAL.black;
      this.px(f.x + sway, f.y - 6, c); // 頭
      this.rect(f.x, f.y - 5, 1, 3, c); // 胴
      this.px(f.x - 1 + sway, f.y - 4, c); // 腕
      this.px(f.x + 1, f.y - 3, c);
      this.px(f.x - 1, f.y - 2, c); // 脚
      this.px(f.x + 1, f.y - 2, c);
      this.px(f.x - 1, f.y - 1, c);
      this.px(f.x + 1, f.y - 1, c);
    }

    // 霧（ゆっくり流れる）
    this.ctx.globalAlpha = 0.35;
    this.dither(HORIZON - 3, HORIZON + 4, PAL.fog, Math.floor(t * 2));
    this.ctx.globalAlpha = 1;

    // 街灯（ときどき瞬く）
    const lx = 226;
    this.rect(lx, 84, 1, 52, PAL.carShade);
    this.rect(lx - 6, 84, 7, 1, PAL.carShade);
    const flicker = this.noise.next();
    const lampOn = !(frame % 53 < 3 || (frame % 97 < 2 && flicker < 0.7));
    if (lampOn) {
      this.rect(lx - 8, 85, 4, 1, PAL.lamp);
      this.ctx.globalAlpha = 0.28;
      this.ctx.fillStyle = PAL.lampGlow;
      for (let y = 86; y < 138; y++) {
        const half = Math.round((y - 86) * 0.45) + 1;
        for (let x = lx - 6 - half; x <= lx - 6 + half; x++) {
          if (((x + y) & 1) === 0) this.ctx.fillRect(x, y, 1, 1);
        }
      }
      this.ctx.globalAlpha = 1;
    } else {
      this.rect(lx - 8, 85, 4, 1, PAL.carShade);
    }

    this.drawCar(28, 118, frame);

    // 白黒＋差し色の見た目に変換（P1手直し）
    inkify(this.ctx, SCENE_W, SCENE_H, { lo: 0.08, hi: 0.5 });
  }

  /** 走行不能の車（ボンネットが開き、前輪がパンクしている） */
  private drawCar(x: number, y: number, frame: number): void {
    const c = PAL.car;
    const s = PAL.carShade;
    // 車体
    this.rect(x, y, 62, 10, c);
    this.rect(x, y + 8, 62, 2, s);
    this.rect(x + 14, y - 9, 30, 9, c);
    this.rect(x + 16, y - 7, 12, 6, PAL.glass);
    this.rect(x + 30, y - 7, 12, 6, PAL.glass);
    this.rect(x + 14, y - 9, 30, 1, PAL.carLight);
    this.rect(x, y, 62, 1, PAL.carLight);
    // 錆
    this.rect(x + 6, y + 4, 3, 2, PAL.rust);
    this.rect(x + 50, y + 2, 2, 3, PAL.rust);
    // 開いたボンネット（前は右側）
    for (let i = 0; i < 10; i++) this.px(x + 50 + i, y - 1 - Math.floor(i * 0.9), PAL.carLight);
    for (let i = 0; i < 10; i++) this.px(x + 50 + i, y - Math.floor(i * 0.9), s);
    // タイヤ（前輪はつぶれている）
    this.rect(x + 8, y + 9, 9, 5, PAL.tire);
    this.rect(x + 11, y + 10, 3, 2, PAL.grey);
    this.rect(x + 44, y + 11, 11, 3, PAL.tire);
    this.rect(x + 48, y + 11, 3, 1, PAL.grey);
    // 地面の影
    this.rect(x - 2, y + 14, 66, 1, PAL.black);
    // ハザードランプがゆっくり点滅（バッテリーが弱っている）
    if (frame % 30 < 4) {
      this.rect(x + 60, y + 3, 2, 2, '#c98a3a');
      this.rect(x, y + 3, 2, 2, '#c98a3a');
    }
  }
}
