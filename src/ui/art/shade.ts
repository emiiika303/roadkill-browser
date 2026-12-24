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

/** 立っている人（腕は別に足す）。x は体のまん中 */
const stand = (x: number, body = 9): Shape[] => [
  ['oval', x, 48, 7, 8],
  ['line', x, 64, x, 86, body],
  ['line', x - 5, 90, x - 6, 121, 5],
  ['line', x + 5, 90, x + 6, 121, 5],
];
/** 腕（肩→肘→手） */
const arm = (x1: number, y1: number, x2: number, y2: number, x3: number, y3: number): Shape[] => [
  ['line', x1, y1, x2, y2, 3],
  ['line', x2, y2, x3, y3, 3],
];
/** しゃがんでいる人（右向き）。手の先は x+34, 108 のあたり */
const crouch = (x: number): Shape[] => [
  ['oval', x + 14, 72, 7, 8],
  ['line', x + 9, 85, x, 101, 9],
  ['line', x + 2, 106, x + 18, 99, 6],
  ['line', x + 18, 99, x + 17, 118, 5],
  ['line', x, 107, x - 5, 119, 5],
  ['line', x + 12, 86, x + 32, 104, 3],
];
/** 前へ深くかがんだ人（右向き）。頭は x+30, 74 のあたり */
const bend = (x: number): Shape[] => [
  ['oval', x + 32, 74, 7, 8],
  ['line', x + 21, 68, x + 3, 76, 9],
  ['line', x - 1, 84, x - 3, 121, 5],
  ['line', x + 7, 84, x + 9, 121, 5],
];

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
  // 商店街
  stall: [...crouch(116), ['box', 140, 106, 60, 5], ['box', 146, 111, 4, 14], ['box', 190, 111, 4, 14], ['box', 92, 108, 16, 14]],
  shutter: [...stand(140), ...arm(134, 60, 124, 66, 119, 52), ['line', 134, 48, 128, 46, 4], ['box', 112, 22, 6, 102]],
  mannequin: [68, 98, 128, 158, 188].flatMap((x) => stand(x, 8)),
  // 駅前
  queue: [...stand(128), ['box', 92, 125, 72, 2]],
  halt: [...stand(128), ...arm(120, 60, 110, 52, 108, 36), ['oval', 108, 33, 4, 5], ['box', 74, 92, 108, 2]],
  shout: [...stand(128), ...arm(120, 60, 110, 58, 121, 48), ...arm(136, 60, 146, 58, 135, 48)],
  // 病院
  pulse: [...crouch(94), ['box', 120, 108, 74, 5], ['box', 126, 113, 4, 12], ['box', 186, 113, 4, 12], ['line', 130, 102, 176, 102, 6], ['oval', 188, 100, 7, 7]],
  window: [...stand(140), ...arm(134, 60, 124, 56, 117, 46), ...arm(136, 66, 124, 66, 117, 58), ['box', 108, 22, 5, 62], ['box', 108, 84, 12, 4]],
  cars: [...bend(84), ['box', 124, 88, 84, 24], ['box', 140, 72, 50, 16], ['oval', 142, 114, 9, 9], ['oval', 190, 114, 9, 9]],
  // 学校
  tap: [...bend(104), ['box', 132, 86, 60, 6], ['box', 146, 92, 34, 32], ['line', 140, 74, 140, 86, 2]],
  ball: [...stand(116), ...arm(122, 60, 134, 52, 138, 38), ['oval', 154, 28, 6, 6]],
  pool: [['box', 60, 112, 84, 10], ['line', 84, 104, 122, 102, 8], ['oval', 138, 104, 7, 7], ['line', 128, 104, 150, 122, 3], ['line', 80, 104, 66, 107, 5]],
  // 幹線道路
  hood: [...bend(96), ['box', 128, 90, 80, 24], ['line', 130, 90, 158, 52, 2], ['oval', 146, 116, 9, 9], ['oval', 192, 116, 9, 9]],
  line: [...stand(128), ...arm(120, 60, 106, 62, 92, 60), ...arm(136, 60, 150, 62, 164, 60)],
  bridge: [
    ['box', 40, 84, 176, 8],
    ['box', 40, 66, 176, 2],
    ['box', 52, 92, 8, 34],
    ['box', 196, 92, 8, 34],
    ['oval', 128, 36, 6, 7],
    ['line', 128, 50, 128, 84, 7],
    ['line', 134, 48, 144, 40, 3],
    ['line', 144, 40, 146, 26, 3],
  ],
  // 工業地帯
  scrap: [...crouch(92), ['oval', 160, 122, 40, 18], ['oval', 172, 108, 22, 14], ['line', 150, 106, 176, 90, 2], ['line', 178, 100, 196, 84, 2]],
  meal: [['box', 150, 40, 8, 84], ['oval', 126, 72, 7, 8], ['line', 128, 86, 130, 108, 10], ['line', 126, 114, 104, 112, 6], ['line', 104, 112, 100, 122, 5], ['line', 122, 86, 114, 92, 3], ['line', 114, 92, 120, 80, 3]],
  gate: [...stand(128), ...arm(120, 60, 112, 66, 108, 60), ...arm(136, 60, 144, 66, 148, 60), ...[72, 90, 108, 148, 166, 184].map((x): Shape => ['box', x, 30, 3, 96]), ['box', 72, 34, 115, 3], ['box', 72, 116, 115, 3]],
  // 河川・郊外
  nap: [['line', 92, 92, 128, 104, 8], ['oval', 80, 86, 7, 7], ['line', 128, 104, 146, 98, 5], ['line', 146, 98, 156, 114, 5], ['line', 130, 106, 166, 120, 5], ['line', 86, 92, 72, 94, 3]],
  rope: [['oval', 146, 52, 7, 8], ['line', 144, 66, 136, 88, 9], ['line', 134, 92, 120, 120, 5], ['line', 140, 92, 142, 121, 5], ['line', 140, 66, 118, 76, 3], ['line', 142, 72, 118, 78, 3], ['line', 126, 76, 40, 116, 2]],
  sandbag: [...stand(116), ['oval', 118, 42, 18, 7], ...arm(108, 60, 102, 54, 106, 46), ['oval', 164, 118, 15, 7], ['oval', 194, 118, 15, 7], ['oval', 178, 106, 15, 7]],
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
