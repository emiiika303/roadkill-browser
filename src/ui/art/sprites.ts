/**
 * エコーズのドット絵（本作オリジナル）。16×24の文字マップを整数倍で描く。
 * 2枚目の絵は、頭を1ドットずらし、口を開けた形を自動で作る（GDD 8.6：通常と攻撃時の2枚）。
 */
import { PAL } from '../palette';

type Sprite = { map: string[]; colors: Record<string, string> };

const BASE = { k: PAL.black, s: PAL.skin, S: PAL.skinShade, e: PAL.eye, m: PAL.mouth, w: PAL.paper };

export const SPRITES: Record<string, Sprite> = {
  homecomer: {
    colors: { ...BASE, h: PAL.hairDark, c: PAL.suit, C: PAL.suitLight, a: PAL.red, p: '#1d2126' },
    map: [
      '......hhhh......',
      '.....hhhhhh.....',
      '.....hsssssh....',
      '.....seSseS.....',
      '.....ssssss.....',
      '.....sSmmSs.....',
      '......SssS......',
      '....cCwwwwCc....',
      '...cccCwawCccc..',
      '..ccccCcacCcccc.',
      '..cccccCaCccccc.',
      '.sccccccacccccs.',
      '.scccccccccccs..',
      '.S.cccccccccc.S.',
      '...cccccccccc...',
      '...pppppppppp...',
      '...ppppp.pppp...',
      '...pppp..pppp...',
      '...pppp..pppp...',
      '...pppp..pppp...',
      '...pppp...ppp...',
      '...ppp....ppp...',
      '..kkkk....kkkk..',
      '................',
    ],
  },
  clerk: {
    colors: { ...BASE, h: PAL.hairDark, c: '#4a4f4c', C: '#5e645f', a: PAL.apron, A: PAL.apronLight, p: '#2a2d2b' },
    map: [
      '......hhhh......',
      '.....hhhhhhh....',
      '.....hssssshh...',
      '.....seSses.....',
      '.....ssssss.....',
      '.....sSmmSs.....',
      '......SssS......',
      '....ccCwwCcc....',
      '...ccaaaaaaacc..',
      '..cccaaaaaaaccc.',
      '..ccaaawAaaaacc.',
      '.scaaaaAaaaaacs.',
      '.s.aaaaAaaaaa.s.',
      '...aaaaAaaaaa...',
      '...aaaaaaaaaa...',
      '...pppppppppp...',
      '...ppppp.pppp...',
      '...pppp..pppp...',
      '...pppp..pppp...',
      '...pppp..pppp...',
      '...pppp..pppp...',
      '...ppp....ppp...',
      '..kkkk....kkkk..',
      '................',
    ],
  },
  courier: {
    colors: { ...BASE, a: '#3d4a3a', A: PAL.black, c: PAL.uniform, C: PAL.uniformLight, w: PAL.signText, p: '#2e2a22' },
    map: [
      '................',
      '.....aaaaaa.....',
      '....aaaaaaaa....',
      '...AAAAAAAA.....',
      '.....seSses.....',
      '.....ssssss.....',
      '.....sSmmSs.....',
      '......SssS......',
      '....cCccccCc....',
      '...cccCccCcccc..',
      '..ccccCwwCcccc..',
      '..cccccCCccccc..',
      '.sccccccccccccs.',
      '.s.cccccccccc.s.',
      '...cccccccccc...',
      '...pppppppppp...',
      '...ppppp.pppp...',
      '...pppp..pppp...',
      '...pppp..pppp...',
      '...pppp..pppp...',
      '...pppp..pppp...',
      '...ppp....ppp...',
      '..kkkk....kkkk..',
      '................',
    ],
  },
  oldman: {
    colors: { ...BASE, H: PAL.hairWhite, c: PAL.cardigan, C: PAL.cardiganLight, a: '#2a2a2a', p: '#3a3a36' },
    map: [
      '................',
      '................',
      '.......HHHH.....',
      '......HssssH....',
      '......seSses....',
      '......ssssss....',
      '......sSmmSs....',
      '.......SssS.....',
      '.....cccCcccc...',
      '....cccccCcccc..',
      '...ccccccCccccc.',
      '...cCcccccCcccc.',
      '..sccccccCccccs.',
      '..sacccccCcccc..',
      '..aaccccccccc...',
      '....ccccccccc...',
      '....ppppppppp...',
      '....pppp.pppp...',
      '....pppp.pppp...',
      '....pppp.pppp...',
      '....pppp.pppp...',
      '....ppp...ppp...',
      '...kkkk..kkkk...',
      '................',
    ],
  },
};

export const SPRITE_W = 16;
export const SPRITE_H = 24;

/** frame 1 は攻撃時の絵（頭が前に出て、口が開く） */
export function drawSprite(
  ctx: CanvasRenderingContext2D,
  id: string,
  x: number,
  y: number,
  scale: number,
  frame: 0 | 1,
  opts: { dim?: boolean } = {},
): void {
  const sp = SPRITES[id];
  if (!sp) return;
  const headEnd = sp.map.findIndex((row) => /[cC]/.test(row));
  sp.map.forEach((row, ry) => {
    for (let rx = 0; rx < row.length; rx++) {
      let ch = row[rx] ?? '.';
      if (ch === '.') continue;
      const below = sp.map[ry - 1]?.[rx];
      // 口を開ける：口の下の1段も口の色にする
      if (frame === 1 && below === 'm' && (ch === 's' || ch === 'S')) ch = 'm';
      const color = sp.colors[ch];
      if (!color) continue;
      const dx = frame === 1 && ry < headEnd ? 1 : 0;
      ctx.fillStyle = color;
      ctx.fillRect(x + (rx + dx) * scale, y + ry * scale, scale, scale);
    }
  });
  if (opts.dim) {
    ctx.globalAlpha = 0.45;
    ctx.fillStyle = PAL.black;
    sp.map.forEach((row, ry) => {
      for (let rx = 0; rx < row.length; rx++) if (row[rx] !== '.') ctx.fillRect(x + rx * scale, y + ry * scale, scale, scale);
    });
    ctx.globalAlpha = 1;
  }
}
