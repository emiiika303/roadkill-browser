/**
 * 「影」の仮の絵（ディレクターの絵 scene_ev_shade_○○.png が届くまで）。
 * いまの場所の絵の上に、真っ黒な人の形を重ねる。ふつうの人の姿勢で、正体で形を変えない（感染者の絵は使わない）。
 * 形を決めるところ（shadeCells）は純粋な関数。
 */
import { INK } from './ink';

/** 256×144のマス。0＝何もなし、1＝影、2＝影のまわりの明るいふち */
export const SHADE_W = 256;
export const SHADE_H = 144;

type Shape =
  /** 太さのある線（腕・脚・体） */
  | ['line', x1: number, y1: number, x2: number, y2: number, r: number]
  | ['oval', x: number, y: number, rx: number, ry: number]
  | ['box', x: number, y: number, w: number, h: number];

const SHAPES: Record<string, Shape[]> = {
  // 電柱の下にしゃがんで、両手を靴にのばす
  lace: [
    ['box', 118, 0, 9, 118],
    ['oval', 154, 72, 7, 8],
    ['line', 158, 84, 166, 101, 9],
    ['line', 165, 105, 149, 98, 6],
    ['line', 149, 98, 148, 117, 5],
    ['line', 166, 106, 172, 118, 5],
    ['line', 172, 119, 180, 119, 3],
    ['line', 156, 86, 146, 114, 3],
    ['line', 143, 119, 150, 119, 3],
  ],
  // 電話ボックスの中で、受話器を耳に当てる
  phone: [
    ['box', 98, 14, 60, 5],
    ['box', 98, 19, 3, 104],
    ['box', 155, 19, 3, 104],
    ['box', 98, 120, 60, 4],
    ['oval', 126, 43, 7, 8],
    ['line', 129, 58, 131, 84, 9],
    ['line', 128, 88, 127, 118, 5],
    ['line', 135, 88, 136, 118, 5],
    ['line', 127, 58, 117, 60, 3],
    ['line', 117, 60, 120, 46, 3],
    ['line', 120, 39, 120, 50, 2],
  ],
  // 大きな箱を抱えて、門の戸に片手を当てる
  parcel: [
    ['box', 88, 34, 5, 92],
    ['box', 88, 34, 30, 4],
    ['oval', 143, 48, 7, 8],
    ['line', 143, 62, 144, 86, 10],
    ['line', 139, 90, 138, 121, 5],
    ['line', 149, 90, 150, 121, 5],
    ['box', 116, 70, 28, 23],
    ['line', 137, 61, 112, 56, 3],
    ['line', 112, 56, 95, 55, 3],
  ],
  // 塀に両腕をつき、顔を伏せる
  wall: [
    ['box', 86, 30, 7, 96],
    ['oval', 109, 55, 7, 8],
    ['line', 116, 66, 124, 90, 9],
    ['line', 121, 93, 119, 122, 5],
    ['line', 128, 93, 131, 122, 5],
    ['line', 114, 64, 96, 50, 4],
    ['line', 116, 70, 96, 58, 4],
  ],
  // 縁石に座り、膝の上の物に手をのせる
  lap: [
    ['box', 84, 112, 88, 5],
    ['oval', 133, 62, 7, 8],
    ['line', 136, 76, 140, 100, 9],
    ['line', 138, 105, 118, 100, 6],
    ['line', 118, 100, 116, 122, 4],
    ['line', 112, 124, 119, 124, 3],
    ['oval', 121, 92, 8, 5],
    ['line', 132, 76, 129, 90, 3],
    ['line', 129, 90, 121, 88, 3],
  ],
  // 道の奥から、こちらへ走ってくる
  run: [
    ['oval', 128, 63, 5, 6],
    ['line', 128, 74, 128, 91, 7],
    ['line', 125, 94, 122, 106, 4],
    ['line', 122, 106, 124, 118, 3],
    ['line', 132, 94, 135, 103, 4],
    ['line', 135, 103, 134, 110, 3],
    ['line', 122, 72, 118, 82, 3],
    ['line', 118, 82, 123, 86, 2],
    ['line', 134, 72, 138, 81, 3],
    ['line', 138, 81, 134, 77, 2],
  ],
};

/** 仮の影が用意されている id（shade_○○ の ○○） */
export const SHADE_IDS = Object.keys(SHAPES);

function covers(s: Shape, x: number, y: number): boolean {
  if (s[0] === 'box') return x >= s[1] && x < s[1] + s[3] && y >= s[2] && y < s[2] + s[4];
  if (s[0] === 'oval') return ((x - s[1]) / s[3]) ** 2 + ((y - s[2]) / s[4]) ** 2 <= 1;
  const [, x1, y1, x2, y2, r] = s;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy || 1)));
  return (x - x1 - t * dx) ** 2 + (y - y1 - t * dy) ** 2 <= r * r;
}

/** 影のマス。知らない id なら null */
export function shadeCells(id: string): Uint8Array | null {
  const shapes = SHAPES[id];
  if (!shapes) return null;
  const cells = new Uint8Array(SHADE_W * SHADE_H);
  for (let y = 0; y < SHADE_H; y++) for (let x = 0; x < SHADE_W; x++) if (shapes.some((s) => covers(s, x, y))) cells[y * SHADE_W + x] = 1;
  // 背景の線や夜の暗さにまぎれないように、まわりを2マス明るくする
  const out = cells.slice();
  for (let y = 0; y < SHADE_H; y++)
    for (let x = 0; x < SHADE_W; x++) {
      if (cells[y * SHADE_W + x]) continue;
      for (let dy = -2; dy <= 2; dy++)
        for (let dx = -2; dx <= 2; dx++) {
          const xx = x + dx;
          const yy = y + dy;
          if (xx >= 0 && xx < SHADE_W && yy >= 0 && yy < SHADE_H && cells[yy * SHADE_W + xx]) out[y * SHADE_W + x] = 2;
        }
    }
  return out;
}

const cache = new Map<string, HTMLCanvasElement>();
/** 場所の絵の上に、仮の黒い影を重ねる。illust は「shade_○○」 */
export function drawShade(ctx: CanvasRenderingContext2D, illust: string, w: number, h: number): void {
  let cv = cache.get(illust);
  if (!cv) {
    const cells = shadeCells(illust.replace(/^shade_/, ''));
    if (!cells) return;
    cv = document.createElement('canvas');
    cv.width = SHADE_W;
    cv.height = SHADE_H;
    const g = cv.getContext('2d');
    if (!g) return;
    // 背景は1マスおきに紙の色を置いて、白くかすませる
    g.fillStyle = INK.paper;
    for (let y = 0; y < SHADE_H; y++) for (let x = 0; x < SHADE_W; x++) if (cells[y * SHADE_W + x] === 2 || (cells[y * SHADE_W + x] === 0 && (x + y) % 2 === 0)) g.fillRect(x, y, 1, 1);
    g.fillStyle = INK.ink;
    for (let i = 0; i < cells.length; i++) if (cells[i] === 1) g.fillRect(i % SHADE_W, Math.floor(i / SHADE_W), 1, 1);
    cache.set(illust, cv);
  }
  const smooth = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(cv, 0, 0, w, h);
  ctx.imageSmoothingEnabled = smooth;
}
