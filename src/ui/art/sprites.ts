/**
 * エコーズのドット絵（本作オリジナル）。16×24の文字マップを整数倍で描く。
 * 2枚目の絵は、頭を1ドットずらし、口を開けた形を自動で作る（GDD 8.6：通常と攻撃時の2枚）。
 */
import { PAL } from '../palette';
import { drawMap, scale2x } from './ink';
import { ENEMY_STANDIN } from './standin';

type Sprite = { map: string[]; colors: Record<string, string> };

const BASE = { k: PAL.black, s: PAL.skin, S: PAL.skinShade, e: PAL.eye, m: PAL.mouth, w: PAL.paper };
/** 生きている人：肌は温かい色、目は黒 */
const HUMAN = { ...BASE, s: '#a89c84', S: '#7e7462', e: PAL.black };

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
  commuter: {
    colors: { ...BASE, h: PAL.hairDark, c: '#3a4048', C: '#4e5660', t: PAL.red, b: PAL.woodDark, p: '#22262b' },
    map: [
      '......hhhh......',
      '.....hhhhhh.....',
      '.....hsssss.....',
      '.....seSses.....',
      '.....ssssss.....',
      '.....sSmmSs.....',
      '......SssS......',
      '....cCwtwwCc....',
      '...cccCwtwCccc..',
      '..ccccCwtwCcccc.',
      '..cccccCtCccccc.',
      '.sccccccCcccccs.',
      '.s.cccccccccc.sb',
      '...cccccccccc.bb',
      '...cccccccccc.bb',
      '...pppppppppp...',
      '...ppppp.pppp...',
      '....ppp...ppp...',
      '....ppp....ppp..',
      '...ppp.....ppp..',
      '...ppp......ppp.',
      '..ppp.......ppp.',
      '.kkkk......kkkk.',
      '................',
    ],
  },
  nurse: {
    colors: { ...BASE, h: PAL.hairDark, c: '#c8c6ba', C: '#e0ddd0', n: '#9fa49a', p: '#b0b2a8' },
    map: [
      '.....wwwwww.....',
      '.....wnnnnw.....',
      '.....hhhhhh.....',
      '....hhsssshh....',
      '....hseSsesh....',
      '.....ssssss.....',
      '.....sSmmSs.....',
      '......SssS......',
      '....cCCwwCCc....',
      '...ccccCCcccc...',
      '..cccccCCccccc..',
      '..ccnccCCccncc..',
      '.sccccccccccccs.',
      '.s.cccccccccc.s.',
      '...cccccccccc...',
      '...cccccccccc...',
      '....cccccccc....',
      '....ss....ss....',
      '....ss....ss....',
      '....pp....pp....',
      '....pp....pp....',
      '....pp....pp....',
      '...wwww..wwww...',
      '................',
    ],
  },
  driver: {
    colors: { ...BASE, a: '#2e3a44', A: PAL.black, g: PAL.paper, c: '#34404a', C: '#4a5864', y: PAL.signText, p: '#252c33' },
    map: [
      '................',
      '.....aaaaaa.....',
      '....aayyyyaa....',
      '...AAAAAAAAAA...',
      '.....seSses.....',
      '.....ssssss.....',
      '.....sSmmSs.....',
      '......SssS......',
      '....cCwwwwCc....',
      '...cccCwwCcccc..',
      '..ccccCccCccccc.',
      '..cyccCccCccccc.',
      '.gccccccccccccg.',
      '.ggcccccccccc.gg',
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
  swarm: {
    colors: { ...BASE, h: PAL.hairDark, c: '#3a4048', C: '#4e5660', d: '#2e2a26', D: '#46403a', p: '#22262b' },
    map: [
      '..hh........hh..',
      '.hssh..hh..hssh.',
      '.seSs.hssh.seSs.',
      '.smms.seSs.smms.',
      '..ss..smms..ss..',
      '.cCcc..ss..ddDd.',
      'ccCccccCCcdddDdd',
      'cccccCcCCcCddddd',
      'scccscccccccddds',
      '.cccsccccccsddd.',
      '.cccsccccccsddd.',
      '.pppcccccccdppp.',
      '.pp.cccccccd.pp.',
      '.pp.ppppppp..pp.',
      '.pp.ppp.ppp..pp.',
      '.kk.ppp.ppp..kk.',
      '....ppp.ppp.....',
      '....ppp.ppp.....',
      '....ppp.ppp.....',
      '....ppp..ppp....',
      '...ppp...ppp....',
      '...ppp....ppp...',
      '..kkkk....kkkk..',
      '................',
    ],
  },
  director: {
    colors: { ...BASE, H: PAL.hairWhite, c: '#c8c6ba', C: '#e0ddd0', g: PAL.grey, t: '#3a4048', p: '#3a3a36' },
    map: [
      '................',
      '......HHHH......',
      '.....HHHHHH.....',
      '.....HsssssH....',
      '.....seSses.....',
      '.....ssssss.....',
      '.....sSmmSs.....',
      '......SssS......',
      '....cCgttgCc....',
      '...ccCgttgCcc...',
      '..cccCgttgCccc..',
      '..cccCCgggCccc..',
      '.sccccCCtCCcccs.',
      '.s.cccCCtCCccc.s',
      '...cccCCtCCccc..',
      '...cccCCtCCccc..',
      '...cccCC.CCccc..',
      '...ccc.ppp.ccc..',
      '....c..ppp..c...',
      '.......p.p......',
      '......pp.pp.....',
      '......pp.pp.....',
      '.....kkk.kkk....',
      '................',
    ],
  },
  giant: {
    colors: { ...BASE, h: PAL.hairDark, c: PAL.uniform, C: PAL.uniformLight, b: '#8a7a5a', B: '#5a4c36', p: '#2e2a22' },
    map: [
      '.....hhhhhh.....',
      '....hssssssh....',
      '....seSSSSes....',
      '....ssssssss....',
      '....sSmmmmSs....',
      '.....SssssS.....',
      '..cccCCccCCccc..',
      '.ccccCCccCCcccc.',
      'ccccccCccCcccccc',
      'cccbbbbbbbbbbccc',
      'cccbBbbbbbbbBccc',
      'sccbbbbBBbbbbccs',
      'sccbbbbbbbbbbccs',
      'ssccccccccccccss',
      '.sccccccccccccs.',
      '..cccccccccccc..',
      '..pppppppppppp..',
      '..pppppp.ppppp..',
      '..ppppp...pppp..',
      '..ppppp...pppp..',
      '..ppppp...pppp..',
      '..ppppp...pppp..',
      '.kkkkkk...kkkkk.',
      '................',
    ],
  },
  student: {
    colors: { ...BASE, h: PAL.hairDark, c: '#23282e', C: '#363d45', b: '#3c3f4a', t: PAL.paper, p: '#1d2126', u: '#c8c6ba' },
    map: [
      '......hhhh......',
      '.....hhhhhh.....',
      '....hhhhhhhh....',
      '....hseSseSh....',
      '.....ssssss.....',
      '.....sSmmSs.....',
      '......SssS......',
      '....cccttccc....',
      '...ccccCtCcccb..',
      '..cccccCcCcccbb.',
      '..cccccCcCcccbb.',
      '.scccccccccccbs.',
      '.s.ccccccccccb..',
      '...cccccccccc...',
      '...cccccccccc...',
      '...pppppppppp...',
      '...ppppp.pppp...',
      '....ppp..ppp....',
      '....ppp..ppp....',
      '....ppp..ppp....',
      '....ppp..ppp....',
      '....ss....ss....',
      '...uuuu..uuuu...',
      '................',
    ],
  },
  guard: {
    colors: { ...BASE, h: '#2a3138', H: '#3e4852', y: PAL.signText, c: '#2e3640', C: '#424d59', b: PAL.black, p: '#232930', l: PAL.lamp },
    map: [
      '................',
      '.....hhhhhh.....',
      '....hhhhyhhh....',
      '...HHHHHHHHHH...',
      '.....seSseS.....',
      '.....ssssss.....',
      '.....sSmmSs.....',
      '......SssS......',
      '....cCcwwcCc....',
      '...ccyCcccCcc...',
      '..ccccCccccCcc..',
      '..ccccCccccCcc..',
      '.sbbbbbbbbbbbbs.',
      '.scccccccccccl..',
      '.S.cccccccccclS.',
      '...cccccccccc...',
      '...pppppppppp...',
      '...pppp..pppp...',
      '...pppp..pppp...',
      '...pppp..pppp...',
      '...pppp..pppp...',
      '...pppp..pppp...',
      '..kkkkk..kkkkk..',
      '................',
    ],
  },
  screamer: {
    colors: { ...BASE, h: '#3a2f2b', c: '#5a4a52', C: '#706070', a: PAL.red, p: '#2a2d2b' },
    map: [
      '.....hhhhhh.....',
      '....hhhhhhhh....',
      '...hhhsssshhh...',
      '...hhseSseshh...',
      '...hhssssssh....',
      '...h.smmmms.h...',
      '.....smmmms.....',
      '......SmmS......',
      'ss..cCcwwcCc..ss',
      '.sscccCcccCccss.',
      '...cccCcacCccc..',
      '...ccccCaCcccc..',
      '...cccccacccc...',
      '...cccccccccc...',
      '...cccccccccc...',
      '....cccccccc....',
      '....cccccccc....',
      '....ss....ss....',
      '....ss....ss....',
      '....ss....ss....',
      '....ss....ss....',
      '....ss....ss....',
      '...kkk....kkk...',
      '................',
    ],
  },
  broadcaster: {
    colors: { ...BASE, h: PAL.hairDark, c: '#23282e', C: '#363d45', r: PAL.signText, t: PAL.paper, p: '#1d2126', u: '#c8c6ba', g: PAL.grey },
    map: [
      '.....hhhhhh.....',
      '....hhhhhhhh....',
      '...hhhhhhhhhh...',
      '...hhseSseShh...',
      '...hhssssssh....',
      '...hhsSmmSshh...',
      '...hh.SssS.hh...',
      '...hcccttcccg...',
      '..ccccCtCccggg..',
      '..rrrcCcCcccg...',
      '..rrrcCcCcccg...',
      '.sccccccccccg...',
      '.s.cccccccccg...',
      '...ccccccccccc..',
      '...ccccccccccc..',
      '...cccccccccccc.',
      '...cccccccccccc.',
      '....ss....ss....',
      '....ss....ss....',
      '....ss....ss....',
      '....ss....ss....',
      '....ss....ss....',
      '...uuuu..uuuu...',
      '................',
    ],
  },
  fireman: {
    colors: { ...BASE, h: '#3a3f3b', y: PAL.signText, c: '#4f4a3c', C: '#6a6350', r: PAL.paper, p: '#3a3630', a: PAL.grey, A: PAL.woodDark },
    map: [
      '.....hhhhhh.....',
      '....hhhyyhhh....',
      '...hhhhhhhhhh...',
      '.....seSseS.....',
      '.....ssssss.....',
      '.....sSmmSs.....',
      '....hhSssShh....',
      '...cccCwwCccc...',
      '..ccccCccCcccc..',
      '..crrrrrrrrrrc..',
      '..ccccCccCcccca.',
      '.sccccCccCcccsa.',
      '.s.cccCccCccc.a.',
      '...crrrrrrrrc.a.',
      '...cccccccccc.A.',
      '...pppppppppp.A.',
      '...pppp..pppp...',
      '...pppp..pppp...',
      '...prrp..prrp...',
      '...pppp..pppp...',
      '...pppp..pppp...',
      '...pppp..pppp...',
      '..kkkkk..kkkkk..',
      '................',
    ],
  },
  fisher: {
    colors: { ...BASE, h: PAL.hairWhite, c: '#4b5f52', C: '#62786a', v: '#5a4634', p: '#2e3330', b: '#1d2126', g: PAL.grey },
    map: [
      '....hhhhhhh.....',
      '...hhhhhhhhh..g.',
      '.....shhhhs..g..',
      '.....seSseS..g..',
      '.....ssssss.g...',
      '.....sSmmSs.g...',
      '......SssS.g....',
      '....vvCwwCvg....',
      '...vvvvCCvvgv...',
      '..vvvvvCCvvgvv..',
      '..cvvvvvvvgvvc..',
      '.sccvvvvvvgvccs.',
      '.s.ccvvvvgvcc.s.',
      '...cccccccccc...',
      '...cccccccccc...',
      '...pppppppppp...',
      '...pppp..pppp...',
      '...pppp..pppp...',
      '...pppp..pppp...',
      '...bbbb..bbbb...',
      '...bbbb..bbbb...',
      '...bbbb..bbbb...',
      '..bbbbb..bbbbb..',
      '................',
    ],
  },
  foreman: {
    colors: { ...BASE, h: PAL.hairDark, c: '#4a5058', C: '#5e6670', y: PAL.signText, o: '#1d2126', p: '#3a3f46', g: PAL.grey },
    map: [
      '.....hhhhhh.....',
      '....hhhhhhhh....',
      '...hhssssssh....',
      '...sseSsseSss...',
      '...ssssssssss...',
      '...ssSmmmmSss...',
      '....sSssssSs....',
      '..ccccCwwCcccc..',
      '.cccccCyyCccccc.',
      'ccccocCccCcocccc',
      'cccccoCccCocccgc',
      'sccccccccccccsgs',
      'sscccccccccccsgs',
      's.cccccooccccsg.',
      '..cccccccccccc..',
      '..pppppppppppp..',
      '..ppppp..ppppp..',
      '..ppppp..ppppp..',
      '..ppppp..ppppp..',
      '..ppppp..ppppp..',
      '..ppppp..ppppp..',
      '..ppppp..ppppp..',
      '.kkkkkk..kkkkkk.',
      '................',
    ],
  },

  // ---- 人間の敵（P4後半③）：生きている人の肌、目は赤くしない
  looter: {
    colors: { ...HUMAN, h: '#2a2d2b', c: '#3f4440', C: '#545a55', b: '#5a4634', p: '#2a2d2b', g: PAL.grey },
    map: [
      '.....hhhhhh.....',
      '....hhhhhhhh....',
      '....hhseSseh....',
      '.....ssssss.....',
      '.....kkkkkk.....',
      '.....kSmmSk.....',
      '......kkkk......',
      '....cCcwwcCc....',
      '...cccCccCcccb..',
      '..ccccCccCccbbb.',
      '..ccccCccCccbbb.',
      '.sccccCccCccbbs.',
      '.s.cccCccCcc.bg.',
      '...cccccccccc.g.',
      '...cccccccccc.g.',
      '...pppppppppp...',
      '...pppp..pppp...',
      '...pppp..pppp...',
      '...pppp..pppp...',
      '...pppp..pppp...',
      '...pppp..pppp...',
      '...pppp..pppp...',
      '..kkkkk..kkkkk..',
      '................',
    ],
  },
  vigilante: {
    colors: { ...HUMAN, h: PAL.hairDark, c: '#4f4a3c', C: '#6a6350', y: PAL.signText, p: '#33363a', a: PAL.woodDark, A: PAL.wood },
    map: [
      '.....hhhhhh.....',
      '....hhhhhhhh....',
      '.....hsssssh....',
      '.....seSseS.....',
      '.....ssssss.....',
      '.....sSmmSs.....',
      '......SssS......',
      '....cCwwwwCc..A.',
      '...cccCccCccc.A.',
      '..yyyyyyyyyyyyA.',
      '..ccccCccCccccA.',
      '.sccccCccCccccs.',
      '.s.cccCccCccc.a.',
      '...cccccccccc...',
      '...cccccccccc...',
      '...pppppppppp...',
      '...pppp..pppp...',
      '...pppp..pppp...',
      '...pppp..pppp...',
      '...pppp..pppp...',
      '...pppp..pppp...',
      '...pppp..pppp...',
      '..kkkkk..kkkkk..',
      '................',
    ],
  },
  survivor: {
    colors: { ...HUMAN, h: '#3a3f3b', c: '#5a4a52', C: '#706070', b: PAL.grey, p: '#2e3330' },
    map: [
      '................',
      '......hhhh......',
      '.....hhhhhh.....',
      '.....hseSeh.....',
      '.....ssssss.....',
      '.....sSmmSs.....',
      '......SssS......',
      '...bbcCwwCcbb...',
      '..bbbcCccCcbbb..',
      '..bbccCccCccbb..',
      '.sbbccCccCccbbs.',
      '.ssbcccccccbbss.',
      '...bcccccccccb..',
      '...cccccccccc...',
      '...cccccccccc...',
      '...pppppppppp...',
      '...pppp..pppp...',
      '...pppp..pppp...',
      '...pppp..pppp...',
      '...pppp..pppp...',
      '...pppp..pppp...',
      '....ppp..ppp....',
      '...kkkk..kkkk...',
      '................',
    ],
  },
  leader: {
    colors: { ...HUMAN, h: PAL.hairDark, c: '#4b5f52', C: '#62786a', y: PAL.signText, p: '#2b3036', g: PAL.grey, G: '#5f5b4c' },
    map: [
      '....hhhhhhhh....',
      '...hhhhhhhhhh...',
      '...yyyyyyyyyy...',
      '....sseSseSs....',
      '....ssssssss....',
      '....shSmmShs....',
      '.....hhhhhh.....',
      '...ccCwwwwCcc...',
      '..cccCcyycCccc..',
      '.ccccCccccCcccc.',
      '.ccccCccccCccccG',
      'scccccCccCccccsG',
      'sscccccccccccssG',
      's..cccccccccc.gG',
      '...cccccccccc.g.',
      '...pppppppppp...',
      '...ppppp.pppp...',
      '...pppp..pppp...',
      '...pppp..pppp...',
      '...pppp..pppp...',
      '...pppp..pppp...',
      '...pppp..pppp...',
      '..kkkkk..kkkkk..',
      '................',
    ],
  },
};

/** コードで描いた絵。専用の絵を待っている敵は、今の絵で代わりにする */
export const codeSprite = (id: string): Sprite | undefined => SPRITES[id] ?? SPRITES[ENEMY_STANDIN[id] ?? ''];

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
  const sp = codeSprite(id);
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

// ---------------------------------------------------------------- 大きな絵（P1手直し：戦闘で大きく見せる）

/** 2枚目（攻撃時）の文字マップ：頭が1ドット前に出て、口が開く */
export function spriteFrameMap(id: string, frame: 0 | 1): string[] {
  const sp = codeSprite(id);
  if (!sp) return [];
  if (frame === 0) return sp.map;
  const headEnd = sp.map.findIndex((row) => /[cC]/.test(row));
  return sp.map.map((row, ry) => {
    let out = '';
    for (let rx = 0; rx < row.length; rx++) {
      let ch = ry < headEnd ? (row[rx - 1] ?? '.') : (row[rx] ?? '.');
      const above = ry < headEnd ? sp.map[ry - 1]?.[rx - 1] : sp.map[ry - 1]?.[rx];
      if (above === 'm' && (ch === 's' || ch === 'S')) ch = 'm';
      out += ch;
    }
    return out;
  });
}

const bigCache = new Map<string, HTMLCanvasElement>();

/** 絵の周りに1ドットの黒い縁取り（O）を付ける。白っぽい背景でも輪郭が読めるように */
function outline(map: string[]): string[] {
  const at = (x: number, y: number): string => map[y]?.[x] ?? '.';
  return map.map((row, y) =>
    Array.from(row, (ch, x) => (ch === '.' && (at(x - 1, y) !== '.' || at(x + 1, y) !== '.' || at(x, y - 1) !== '.' || at(x, y + 1) !== '.') ? 'O' : ch)).join(''),
  );
}

/** Scale2xを2回かけた64×96の絵（キャッシュする） */
function bigSprite(id: string, frame: 0 | 1): HTMLCanvasElement | null {
  const key = `${id}:${frame}`;
  const hit = bigCache.get(key);
  if (hit) return hit;
  const sp = codeSprite(id);
  if (!sp) return null;
  const map = outline(scale2x(scale2x(spriteFrameMap(id, frame))));
  const cv = document.createElement('canvas');
  cv.width = SPRITE_W * 4;
  cv.height = SPRITE_H * 4;
  const g = cv.getContext('2d');
  if (!g) return null;
  drawMap(g, map, { ...sp.colors, O: PAL.black }, 0, 0, 1);
  bigCache.set(key, cv);
  return cv;
}

export function drawSpriteBig(ctx: CanvasRenderingContext2D, id: string, x: number, y: number, w: number, h: number, frame: 0 | 1): void {
  const img = bigSprite(id, frame);
  if (!img) return;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}
