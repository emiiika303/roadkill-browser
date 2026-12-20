/**
 * 白黒＋差し色1色の見た目（GDD 4.2）。
 * 色つきで描いた絵を、紙（生成り）とインク（黒）の網点に変換し、赤い部分だけ差し色（赤褐色）で残す。
 */

export const INK = {
  paper: '#dcd8bd',
  paperShade: '#c9c6a8',
  ink: '#1c1e19',
  accent: '#8e3a26',
} as const;

const hex = (h: string): [number, number, number] => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const PAPER = hex(INK.paper);
const INKC = hex(INK.ink);
const ACC = hex(INK.accent);

/** 4×4のベイヤー行列（網点のしきい値） */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);

export interface InkOpts {
  /** 明るさの下限・上限（この範囲を白黒に引き伸ばす） */
  lo?: number;
  hi?: number;
}

/** キャンバスの中身を網点の白黒＋差し色に変換する */
export function inkify(ctx: CanvasRenderingContext2D, w: number, h: number, opts: InkOpts = {}): void {
  const lo = opts.lo ?? 0.1;
  const hi = opts.hi ?? 0.55;
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const r = d[i] ?? 0;
      const g = d[i + 1] ?? 0;
      const b = d[i + 2] ?? 0;
      const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      const t = BAYER[(y & 3) * 4 + (x & 3)] ?? 0.5;
      let out: [number, number, number];
      // はっきり赤い部分は差し色にする（目、血、赤い車など）
      if (r > 80 && r > g * 1.55 && r > b * 1.55) out = lum > 0.12 || t < 0.5 ? ACC : INKC;
      else {
        // 5段階に丸めてから網点にする（ざらつきを抑え、模様をそろえる）
        const v = Math.round(Math.min(1, Math.max(0, (lum - lo) / (hi - lo))) * 4) / 4;
        out = v > t ? PAPER : INKC;
      }
      d[i] = out[0];
      d[i + 1] = out[1];
      d[i + 2] = out[2];
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
}

/**
 * もともと白黒（＋赤）で描かれた絵を、紙・インク・差し色の3色に置き換える（用意された敵の絵）。
 * 網点にはしない（絵にある模様をそのまま残す）。透明な部分は透明のまま。
 */
export function inkLineArt(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    if ((d[i + 3] ?? 0) < 128) {
      d[i + 3] = 0;
      continue;
    }
    const r = d[i] ?? 0;
    const g = d[i + 1] ?? 0;
    const b = d[i + 2] ?? 0;
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    const out = r > 80 && r > g * 1.55 && r > b * 1.55 ? ACC : lum > 0.5 ? PAPER : INKC;
    d[i] = out[0];
    d[i + 1] = out[1];
    d[i + 2] = out[2];
    d[i + 3] = 255;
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
