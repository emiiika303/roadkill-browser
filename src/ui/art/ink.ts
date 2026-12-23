/**
 * 携帯ゲーム機の白黒液晶をイメージした、緑の4段階の見た目（GDD 4.2）。
 * どの絵も、明るいほうから 紙・薄い緑・濃い緑・インク の4段階に変換する。
 * 赤は「異常なとき」（激昂した敵・流血・絶望値が高いとき・感染・火災）だけに使う。
 */

export const INK = {
  paper: '#c9d3a0',
  light: '#9bab72',
  shade: '#46593a',
  ink: '#141f16',
  accent: '#962618',
} as const;

/** '#rrggbb' を [r, g, b] に */
export const rgb = (h: string): [number, number, number] => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
/** 段階の番号（0＝紙、1＝薄い緑、2＝濃い緑、3＝インク、4＝赤）から色へ */
export const TONE_RGB = [rgb(INK.paper), rgb(INK.light), rgb(INK.shade), rgb(INK.ink), rgb(INK.accent)] as const;
export const RED = 4;

/** 4×4のベイヤー行列（網点のしきい値） */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);

export interface InkOpts {
  /** 明るさの下限・上限（この範囲を4段階に引き伸ばす） */
  lo?: number;
  hi?: number;
}

/** はっきり赤い色か（目、血、炎など） */
export const isRed = (r: number, g: number, b: number): boolean => r > 80 && r > g * 1.55 && r > b * 1.55;
const lumOf = (r: number, g: number, b: number): number => (0.299 * r + 0.587 * g + 0.114 * b) / 255;

/** 色つきで描いた絵を、緑の4段階に変換する（段階のあいだは網点でつなぐ）。赤い部分も緑の濃さに直す */
export function inkify(ctx: CanvasRenderingContext2D, w: number, h: number, opts: InkOpts = {}): void {
  const lo = opts.lo ?? 0.1;
  const hi = opts.hi ?? 0.55;
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const t = BAYER[(y & 3) * 4 + (x & 3)] ?? 0.5;
      const v = Math.min(1, Math.max(0, (lumOf(d[i] ?? 0, d[i + 1] ?? 0, d[i + 2] ?? 0) - lo) / (hi - lo)));
      // 細かく丸めてから網点にする（ざらつきを抑え、模様をそろえる）
      const step = Math.round(v * 12) / 4;
      const tone = 3 - Math.min(3, Math.floor(step) + (step % 1 > t ? 1 : 0));
      d.set([...(TONE_RGB[tone] ?? TONE_RGB[3]), 255], i);
    }
  }
  ctx.putImageData(img, 0, 0);
}

/**
 * 白黒の線画を4段階に分ける。形（線）はそのまま残し、まわりに線が多い白は薄く、まわりに白が多い線は少し明るくする。
 * cells：0＝白、1＝黒、2＝赤、3＝透明。返す値は段階の番号
 */
export function lineTones(cells: Uint8Array, w: number, h: number): Uint8Array {
  const out = new Uint8Array(cells.length);
  const light = (x: number, y: number, self: number): number => {
    const v = x < 0 || y < 0 || x >= w || y >= h ? 3 : (cells[y * w + x] ?? 3);
    return v === 3 ? self : v === 0 ? 1 : 0;
  };
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const c = cells[y * w + x];
      if (c === 2) {
        out[y * w + x] = RED;
        continue;
      }
      const self = c === 0 || c === 3 ? 1 : 0;
      let sum = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) sum += light(x + dx, y + dy, self);
      const v = 0.62 * self + (0.38 * sum) / 9;
      out[y * w + x] = v > 0.86 ? 0 : v > 0.5 ? 1 : v > 0.14 ? 2 : 3;
    }
  return out;
}

export interface LineOpts {
  /** 赤い部分の扱い。red＝赤のまま（流血など）、shade＝濃い緑にする（ふだんの絵） */
  red?: 'red' | 'shade';
  /** 激昂した敵など：濃い緑のところを赤にする */
  hot?: boolean;
}

/**
 * もともと白黒（＋赤）で描かれた絵を、緑の4段階に置き換える（用意された絵）。
 * 透明な部分は透明のまま。
 */
export function inkLineArt(ctx: CanvasRenderingContext2D, w: number, h: number, opts: LineOpts = {}): void {
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const cells = new Uint8Array(w * h);
  for (let i = 0; i < cells.length; i++) {
    const r = d[i * 4] ?? 0;
    const g = d[i * 4 + 1] ?? 0;
    const b = d[i * 4 + 2] ?? 0;
    cells[i] = (d[i * 4 + 3] ?? 0) < 128 ? 3 : isRed(r, g, b) ? 2 : lumOf(r, g, b) > 0.5 ? 0 : 1;
  }
  const tones = lineTones(cells, w, h);
  for (let i = 0; i < cells.length; i++) {
    if (cells[i] === 3) {
      d[i * 4 + 3] = 0;
      continue;
    }
    let t = tones[i] ?? 0;
    if (t === RED && opts.red !== 'red') t = 2;
    if (t === 2 && opts.hot) t = RED;
    d.set([...(TONE_RGB[t] ?? TONE_RGB[3]), 255], i * 4);
  }
  ctx.putImageData(img, 0, 0);
}

/** Scale2x（EPX）：文字マップのドット絵を、ギザギザを残したまま2倍に滑らかにする */
export function scale2x(map: string[]): string[] {
  const h = map.length;
  const w = map[0]?.length ?? 0;
  const at = (x: number, y: number): string => (x < 0 || y < 0 || x >= w || y >= h ? '.' : (map[y]?.[x] ?? '.'));
  const out: string[] = [];
  for (let y = 0; y < h; y++) {
    let r1 = '';
    let r2 = '';
    for (let x = 0; x < w; x++) {
      const p = at(x, y);
      const a = at(x, y - 1);
      const b = at(x + 1, y);
      const c = at(x - 1, y);
      const d = at(x, y + 1);
      r1 += c === a && c !== d && a !== b ? a : p;
      r1 += a === b && a !== c && b !== d ? b : p;
      r2 += d === c && d !== b && c !== a ? c : p;
      r2 += b === d && b !== a && d !== c ? d : p;
    }
    out.push(r1, r2);
  }
  return out;
}

/** 文字マップを色つきで描く（'.' は透明） */
export function drawMap(ctx: CanvasRenderingContext2D, map: string[], colors: Record<string, string>, x: number, y: number, scale = 1): void {
  map.forEach((row, ry) => {
    for (let rx = 0; rx < row.length; rx++) {
      const ch = row[rx] ?? '.';
      const col = colors[ch];
      if (ch === '.' || !col) continue;
      ctx.fillStyle = col;
      ctx.fillRect(x + rx * scale, y + ry * scale, scale, scale);
    }
  });
}

// ---------------------------------------------------------------- 顔の絵（48×48、本作オリジナル）

const FACES: Record<string, string[]> = {
  aoi: [
    '........................',
    '.......kkkkkkkkkk.......',
    '.....kkkkkkkkkkkkkk.....',
    '....kkkkkkkkkkkkkkkk....',
    '....kkkkkkkkkkkkkkkkk...',
    '...kkkkkk......kkkkkk...',
    '...kkkk..........kkkk...',
    '...kkk..kkk..kkk..kkk...',
    '...kk..............kk...',
    '...kk..kgk...kgk...kk...',
    '...kk..............kk...',
    '....k.......g......k....',
    '....k.......g......k....',
    '....k......gg......k....',
    '....k..............k....',
    '.....k....kkkk....k.....',
    '.....k............k.....',
    '......kk........kk......',
    '........kkkkkkkk........',
    '.........k....k.........',
    '.....kkkkk....kkkkk.....',
    '...kkkkkkkg..gkkkkkkk...',
    '..kkkkkkkkkggkkkkkkkkk..',
    '.kkkkkkkkkkkkkkkkkkkkkk.',
  ],
  miho: [
    '..........kkkk..........',
    '.........kkkkkk.........',
    '......kkkkkkkkkkkk......',
    '.....kkkkkkkkkkkkkk.....',
    '....kkkkkkkkkkkkkkkk....',
    '....kkkkk......kkkkk....',
    '...kkkk..........kkkk...',
    '...kkk...kk..kk...kkk...',
    '...kk..............kk...',
    '...kk..kgk...kgk...kk...',
    '...kk..............kk...',
    '...k........g.......k...',
    '...k........g.......k...',
    '...k.......gg.......k...',
    '....k..............k....',
    '....k.....kkkk.....k....',
    '.....k............k.....',
    '......kk........kk......',
    '........kkkkkkkk........',
    '.........k....k.........',
    '......kkkk....kkkk......',
    '....kkkkkg....gkkkkk....',
    '...kkkkkkkg..gkkkkkkk...',
    '..kkkkkkkkkggkkkkkkkkk..',
  ],
  takuya: [
    '........................',
    '.......kkkkkkkkkk.......',
    '......kkkkkkkkkkkk......',
    '.....kkkkkkkkkkkkkk.....',
    '....kkkkkkkkkkkkkkkk....',
    '....kk.kk.kk.kk.kkkk....',
    '...kkk............kkk...',
    '...kk..kkkk..kkkk..kk...',
    '...k..k....kk....k..k...',
    '..kk..k.kg.kk.gk.k..kk..',
    '..kk..k....k.k...k..kk..',
    '...k...kkkk...kkkk..k...',
    '...k........g.......k...',
    '....k......gg......k....',
    '....k..............k....',
    '....k....kkkkkk....k....',
    '.....k............k.....',
    '......kk..g..g..kk......',
    '........kkkkkkkk........',
    '.........k....k.........',
    '....kkkkkkk..kkkkkkk....',
    '..kkkkgkkkkggkkkkgkkkk..',
    '.kkkkkgkkkkkkkkkkgkkkkk.',
    'kkkkkkgkkkkkkkkkkgkkkkkk',
  ],
  nanami: [
    '........................',
    '........kkkkkkkk........',
    '......kkkkkkkkkkkk......',
    '.....kkkkkkkkkkkkkk.....',
    '....kkkkkkkkkkkkkkkk....',
    '....kkkkk.....kkkkkk....',
    '...kkkk.........kkkkk...',
    '...kkk...kk..kk...kkkk..',
    '...kk.............kkkkk.',
    '...kk..kgk...kgk..kkkkk.',
    '...kk.............kkkk..',
    '....k.......g......kk...',
    '....k..gggggggggg..k....',
    '....k..g........g..k....',
    '....k..g..g..g..g..k....',
    '.....k.g........g.k.....',
    '.....k.gggggggggg.k.....',
    '......kk........kk......',
    '........kkkkkkkk........',
    '.........k....k.........',
    '....gggggk....kggggg....',
    '...ggggggg....ggggggg...',
    '..gggggggggkkggggggggg..',
    '.gggggggggkkkkggggggggg.',
  ],
  toko: [
    '........................',
    '.......kkkkkkkkkk.......',
    '.....kkkkkkkkkkkkkk.....',
    '....kkkkkkkkkkkkkkkk....',
    '...kkkkkkkkkkkkkkkkkk...',
    '...kkkk...........kkk...',
    '...kkk.............kk...',
    '...kk..kkkk..kkkk..kk...',
    '...kk.k.gk.kk.kg.k.kk...',
    '...kk..kkkk..kkkk..kk...',
    '...kk..............kk...',
    '...kk.......g......kk...',
    '...kkk......g.....kkk...',
    '...kkk.....gg.....kkk...',
    '...kkkk..........kkkk...',
    '....kkk...kkkk...kkk....',
    '.....k............k.....',
    '......kk........kk......',
    '........kkkkkkkk........',
    '.........k....k.........',
    '.....kkkkk.gg.kkkkk.....',
    '...kkkkkkkggggkkkkkkk...',
    '..kkkkkkkkgggkkkkkkkkk..',
    '.kkkkkkkkkkggkkkkkkkkkk.',
  ],
};

export function drawPortrait(ctx: CanvasRenderingContext2D, id: string): void {
  ctx.fillStyle = INK.paper;
  ctx.fillRect(0, 0, 48, 48);
  const map = FACES[id];
  if (!map) return;
  drawMap(ctx, scale2x(map), { k: INK.ink, g: '#7a7866' }, 0, 0, 1);
  inkify(ctx, 48, 48, { lo: 0.2, hi: 0.7 });
}

export const FACE_IDS = Object.keys(FACES);
export function faceMap(id: string): string[] | undefined {
  return FACES[id];
}
