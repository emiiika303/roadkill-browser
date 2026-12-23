/**
 * BGMの楽譜（本作オリジナル）。書き方は mml.ts の冒頭を参照。
 * 1小節＝16行（4分の4拍子・16分音符きざみ）。ファミコンと同じく、1曲にパルス波2・三角波1・ノイズ1・DPCM1まで。
 *
 * 指示書の11曲すべて（title・exploration・indoor・battle・dangerous・safehouse・night・despair・escape・gameover・ending）、
 * ディレクターが追加した主との戦いの曲（boss）、聴き比べ用の前の案（battle_v1〜v5・boss_v1〜v2・safehouse_v1）。
 */
import type { SongData } from '../driver';
import { hold, looped, ramp, stretch } from './macros';

// ─────────────────────────────────────────────
// title「灰の降る町」：不吉、静かな恐怖（ハ短調、約75BPM、16小節で約51秒）
//   遠い鐘のようなオルゴール → 低い旋律。ベースは半音ずつ下がる（嘆きの低音）。
//   パルス2は旋律を3行遅れでまねる「やまびこ」。ノイズは風、DPCMは遠くの重い音。
// ─────────────────────────────────────────────
const title: SongData = {
  id: 'title',
  title: '灰の降る町',
  note: '不吉、静かな恐怖。遠い鐘と、半音ずつ沈むベース。旋律は3行遅れのやまびこつき（ディレクター決定：タイトル曲はこの曲）',
  speed: 12,
  loop: true,
  instruments: {
    bell: { vol: hold(11, 10, 8, 7, 6, 6, 5, 5, 4, 4, 4, 3, 3, 3, 3, ...stretch([2], 10), ...stretch([1], 14), 0), duty: hold(0), arp: hold(12, 0) },
    lead: { vol: hold(...ramp(3, 10, 8), ...stretch([10], 10), ...ramp(10, 7, 30)), duty: hold(1) },
    bass: { vol: hold(15) },
    wind: { vol: hold(...ramp(0, 3, 90), ...stretch([3], 40), ...ramp(3, 0, 140)), arp: looped(stretch([0, 1, 2, 1, 0, -1], 20), 0) },
    hit: {},
  },
  tracks: [
    {
      ch: 'p1',
      inst: 'bell',
      notes: `
        v12
        c5:4 g4:4 ab4:4 g4:4 | c5:4 g4:4 f#4:8 | c5:4 g4:4 ab4:4 g4:4 | db5:4 c5:4 b4:8
        @lead v11 ~18,4.5
        g4:12 ab4:4 | g4:8 f4:4 eb4:4 | f4:12 eb4:2 d4:2 | d4:16
        c5:12 d5:4 | eb5:8 d5:4 c5:4 | d5:8 f#4:8 | g4:16
        ab4:8 g4:8 | f#4:12 g4:4 | eb4:8 d4:8 | c4:12 r:4`,
    },
    { ch: 'p2', inst: 'bell', echoOf: { ch: 'p1', rows: 3, quieter: 6 } },
    {
      ch: 'tri',
      inst: 'bass',
      notes: `
        c3:14 r:2 | c3:14 r:2 | db3:14 r:2 | db3:8 g2:6 r:2
        c3:14 r:2 | bb2:14 r:2 | ab2:14 r:2 | g2:14 r:2
        [c3:7 r:1]2 | [b2:7 r:1]2 | [bb2:7 r:1]2 | [a2:7 r:1]2
        [ab2:7 r:1]2 | [g2:7 r:1]2 | [ab2:7 r:1]2 | [g2:7 r:1]2`,
    },
    { ch: 'noise', inst: 'wind', notes: 'n4:32 n3:32 n5:32 n3:32 n4:32 n2:32 n4:32 n3:32' },
    { ch: 'dpcm', inst: 'hit', notes: '[$far:64]4' },
  ],
};

// ─────────────────────────────────────────────
// exploration「からっぽの通り」：孤独、不安、緊張（イ短調、約90BPM、24小節で約64秒）
//   時計のような三角波の刻みの上に、まばらな旋律。2小節目まで旋律がない（ひとりきり）。
//   後半（17〜24小節）は旋律が低い同じ音の刻みに変わり、ベースが半音ずつ上がって緊張を高める。
//   夜はパルス2（伴奏）とノイズ（時計の音）を抜く。
// ─────────────────────────────────────────────
const ost = (r: string, o: string, f: string): string => `${r}:2 ${r}:2 ${o}:2 ${r}:2 r:2 ${r}:2 ${f}:2 ${r}:2`;
const pluck = (x: string, y: string, z: string): string => `${x}:2 r:2 ${y}:2 r:4 ${z}:2 r:4`;
const EX_BASS: Record<string, [string, string, string]> = {
  Am: ['a2', 'a3', 'e3'],
  Bb: ['bb2', 'bb3', 'f3'],
  F: ['f2', 'f3', 'c3'],
  E: ['e2', 'e3', 'b2'],
  Dm: ['d3', 'd4', 'a3'],
  'F#o': ['f#2', 'f#3', 'c3'],
  G: ['g2', 'g3', 'd3'],
  'G#o': ['g#2', 'g#3', 'd3'],
};
const EX_PLUCK: Record<string, [string, string, string]> = {
  Am: ['e5', 'a4', 'c5'],
  Bb: ['d5', 'bb4', 'f5'],
  F: ['c5', 'f4', 'a4'],
  E: ['b4', 'e4', 'g#4'],
  Dm: ['a4', 'd4', 'f4'],
};
const EX_A = ['Am', 'Am', 'Bb', 'Am', 'F', 'E', 'Am', 'Am'];
const EX_A2 = ['Am', 'Bb', 'Am', 'F', 'Dm', 'E', 'Am', 'E'];
const EX_B = ['F', 'F#o', 'G', 'G#o', 'Am', 'Bb', 'E', 'E'];
const bassOf = (c: string): string => {
  const v = EX_BASS[c];
  if (!v) throw new Error(`ベースがない：${c}`);
  return ost(...v);
};
const pluckOf = (c: string): string => {
  const v = EX_PLUCK[c];
  if (!v) throw new Error(`伴奏がない：${c}`);
  return pluck(...v);
};

const exploration: SongData = {
  id: 'exploration',
  title: 'からっぽの通り',
  note: '孤独、不安、緊張。時計のような刻みと、まばらな旋律。後半はベースが半音ずつ上がる。夜はパルス2とノイズを抜く',
  speed: 10,
  loop: true,
  night: ['p2', 'noise'],
  instruments: {
    lead: { vol: hold(...ramp(5, 10, 6), ...stretch([10], 6), ...ramp(10, 6, 40)), duty: hold(1) },
    pulse: { vol: hold(9, 7, 5, 4, 3, 2, 1, 0), duty: hold(2) },
    pluck: { vol: hold(9, 7, 5, 4, 3, 3, 2, 2, 1, 1, 1, 0), duty: hold(0) },
    shimmer: { vol: hold(...ramp(1, 6, 40)), duty: hold(0) },
    bass: { vol: hold(...stretch([15], 9), 0) },
    tick: { vol: hold(6, 3, 1, 0) },
    tock: { vol: hold(7, 5, 3, 2, 1, 0), duty: hold(1) },
  },
  tracks: [
    {
      ch: 'p1',
      inst: 'lead',
      notes: `
        v11 ~15,5
        r:16 | r:8 e5:4 c5:4 | d5:12 c5:2 bb4:2 | a4:16
        c5:6 d5:2 e5:8 | f5:8 e5:4 d#5:4 | e5:16 | r:8 a4:2 b4:2 c5:2 d#5:2
        e5:8 a5:4 g5:4 | f5:8 e5:4 d5:4 | e5:12 r:4 | c5:4 d5:4 e5:4 f5:4
        a5:8 g5:4 f5:4 | e5:8 d5:4 b4:4 | c5:12 b4:2 a4:2 | g#4:16
        @pulse v10 ~0
        [c4:2]8 | [c4:2]8 | [d4:2]8 | [d4:2]8 | [e4:2]8 | [f4:2]8
        e4:2 e4:2 f4:2 e4:2 e4:2 e4:2 f4:2 e4:2 | d#4:2 e4:2 d#4:2 e4:2 f4:4 e4:4`,
    },
    {
      ch: 'p2',
      inst: 'pluck',
      notes: `
        v12
        ${[...EX_A, ...EX_A2].map(pluckOf).join(' | ')}
        @shimmer v12 ~25,6
        e5:32 d5:32 c5:16 d5:16 e5:32`,
    },
    { ch: 'tri', inst: 'bass', notes: [...EX_A, ...EX_A2, ...EX_B].map(bassOf).join(' | ') },
    {
      ch: 'noise',
      inst: 'tick',
      notes: `
        v10 [r:4 @tick n13:4 r:4 n13:4]8
        [r:4 @tick n13:4 @tock n6:4 @tick n13:4]8
        v12 [@tick n13:2]64`,
    },
  ],
};

// ─────────────────────────────────────────────
// battle_v1「噛みつく足音」（前の案。聴き比べ用）：焦燥感、切迫感（ホ短調、約150BPM、前奏2小節＋16小節）
//   前奏は三全音（いちばん不安定な音程）の警報。旋律は低め（ディレクターの前の指示：高い音を削る）。
//   前半はパルス2が半音でふるえ、後半は16分の分散和音で走る。DPCMのバスドラ、ノイズのスネアとハイハット。
// ─────────────────────────────────────────────
const drive = (r: string, o: string): string => `${r}:2 ${r}:2 ${o}:2 ${r}:2 ${r}:2 ${r}:2 ${o}:2 ${r}:2`;
const octave = (r: string, o: string): string => `[${r}:2 ${o}:2]4`;
const arp4 = (a: string, b: string, c: string): string => `${a}:1 ${b}:1 ${c}:1 ${b}:1`;
const BT_ROOT: Record<string, [string, string]> = {
  Em: ['e2', 'e3'],
  F: ['f2', 'f3'],
  C: ['c2', 'c3'],
  B: ['b1', 'b2'],
  D: ['d2', 'd3'],
  Bb: ['bb1', 'bb2'],
  Am: ['a1', 'a2'],
};
const BT_ARP: Record<string, [string, string, string]> = {
  Em: ['e4', 'b4', 'e5'],
  C: ['c4', 'g4', 'c5'],
  D: ['d4', 'a4', 'd5'],
  Bb: ['bb3', 'f4', 'bb4'],
  B: ['b3', 'd#4', 'f#4'],
  Am: ['a3', 'e4', 'a4'],
};
const root = (c: string): [string, string] => {
  const v = BT_ROOT[c];
  if (!v) throw new Error(`根音がない：${c}`);
  return v;
};
const arpOf = (c: string, times: number): string => {
  const v = BT_ARP[c];
  if (!v) throw new Error(`分散和音がない：${c}`);
  return `[${arp4(...v)}]${times}`;
};
const HAT_BAR = '@hat n14:2 n14:2 @snare n10:2 @hat n14:2 n14:2 n14:2 @snare n10:2 @hat n14:1 n14:1';

const battleV1: SongData = {
  id: 'battle_v1',
  title: '噛みつく足音（前の案）',
  note: '焦燥感、切迫感。三全音の警報で始まり、半音でふるえる伴奏と低めの旋律。後半は16分の分散和音で走る',
  speed: 6,
  loop: true,
  loopRow: 32,
  instruments: {
    alarm: { vol: hold(12, 12, 10, 8, 6, 4, 2, 0), duty: hold(2) },
    lead: { vol: hold(12, 11, 10, 10, 9, 9, 9, 8), duty: hold(2, 2, 1) },
    shiver: { vol: hold(7, 7, 6, 6, 6, 5), arp: looped([0, 0, 1, 1], 0), duty: hold(1) },
    stab: { vol: hold(8, 6, 4, 3, 2, 0), duty: hold(1) },
    bass: { vol: hold(...stretch([15], 8), 0) },
    hat: { vol: hold(5, 3, 1, 0) },
    snare: { vol: hold(13, 11, 9, 7, 6, 5, 4, 3, 2, 1, 0), arp: hold(0, -2, -3, -4, -4, -5) },
    kick: {},
  },
  tracks: [
    {
      ch: 'p1',
      inst: 'alarm',
      notes: `
        e4:2 r:1 e4:2 r:1 e4:2 r:8 | b3:4 c4:4 c#4:4 d#4:4
        @lead v12
        e4:3 e4:3 g4:2 f#4:2 e4:2 d4:2 e4:2 | b3:6 c4:2 b3:4 g3:4 | f4:3 f4:3 a4:2 g4:2 f4:2 e4:2 f4:2 | e4:12 r:4
        g4:3 g4:3 e4:2 c5:4 b4:4 | a4:4 f#4:4 d#4:8 | e4:2 r:2 e4:2 g4:2 b4:4 a4:2 g4:2 | f4:8 d#4:8
        ~10,6
        c5:8 b4:4 g4:4 | d5:8 c5:4 a4:4 | bb4:8 a4:4 f4:4 | b4:12 r:4
        c5:4 b4:4 c5:4 d5:4 | e5:8 d5:4 b4:4 | c5:2 b4:2 a4:2 g4:2 f4:2 e4:2 d#4:2 b3:2 | e4:16`,
    },
    {
      ch: 'p2',
      inst: 'alarm',
      notes: `
        v10 bb3:2 r:1 bb3:2 r:1 bb3:2 r:8 | g3:4 g#3:4 a3:4 b3:4
        @shiver v9
        b3:16 | b3:8 g3:8 | c4:16 | b3:16 | c4:8 e4:8 | b3:8 a3:8 | b3:16 | c4:8 b3:8
        @stab v10
        ${arpOf('C', 4)} | ${arpOf('D', 4)} | ${arpOf('Bb', 4)} | ${arpOf('B', 4)}
        ${arpOf('C', 4)} | ${arpOf('D', 4)} | ${arpOf('Am', 2)} ${arpOf('B', 2)} | ${arpOf('Em', 4)}`,
    },
    {
      ch: 'tri',
      inst: 'bass',
      notes: `
        e2:2 r:1 e2:2 r:1 e2:2 r:8 | [e2:2]8
        ${['Em', 'Em', 'F', 'Em', 'C', 'B', 'Em'].map((c) => drive(...root(c))).join(' | ')}
        f2:2 f2:2 f3:2 f2:2 b1:2 b1:2 b2:2 b1:2
        ${['C', 'D', 'Bb', 'B', 'C', 'D'].map((c) => octave(...root(c))).join(' | ')}
        [a1:2 a2:2]2 [b1:2 b2:2]2 | ${octave('e2', 'e3')}`,
    },
    {
      ch: 'noise',
      inst: 'snare',
      notes: `
        v11 n10:2 r:1 n10:2 r:1 n10:2 r:8 | [n10:1 r:1]4 [n10:1]8
        [${HAT_BAR}]15
        @snare n10:2 n10:2 n9:2 n9:2 n8:1 n8:1 n8:1 n8:1 n7:4`,
    },
    {
      ch: 'dpcm',
      inst: 'kick',
      notes: `
        $kick:3 $kick:3 $kick:10 | $kick:4 $kick:4 $kick:4 $kick:2 $kick:2
        [$kick:6 $kick:2 $kick:8]8
        [$kick:4]32`,
    },
  ],
};

// ─────────────────────────────────────────────
// battle_v2「群れが来る（前の案）」（聴き比べ用。版0.4.2で公開した戦闘曲）：通常戦闘（ヘ短調、約150BPM、前奏1小節＋24小節）
//   ディレクターがわたした参考音源（戦闘の曲）の解析をもとに作った。参考音源から取ったのは「作り」だけ：
//   約150BPM・1小節1.6秒、ヘ短調でファとドの「パワーコード」（根音と5度）を刻む、低音が半音ずつ動く、
//   8小節の静かな刻み（1拍目と4拍目に強い一撃）→ 8小節の全開（16分で埋まる太鼓と旋律）→ 8小節の半音ずつせり上がる山場、
//   それを最後までくり返す構成、明るめで音量が一定の鳴り方。
//   旋律・刻みの音の並びは本作オリジナル（参考音源の音の並びは使っていない）。
//   ・A（静かな刻み）：パルス1（根音）とパルス2（5度）と三角波が同じ刻み。1拍目と4拍目にバスドラとスネアの一撃
//   ・B（全開）：パルス1が旋律、パルス2が16分の刻み（低い音域）、三角波が8分で走る。ハイハットは16分、スネアは2拍目と4拍目
//     旋律は低め（ファ3〜レ♭4）。狂った人の声のイメージ：同じ音をぶつぶつくり返す、半音で這い上がり・ずり落ちる、
//     三全音（シ）に飛ぶ、ふらつく大きなビブラート、音色がゆらぐ（パルスの幅が細かく入れ替わる）
//   ・C（せり上がる山場）：低音がレ♭→レ→ミ♭→ミと半音ずつ上がる。旋律は低い長い音で、大きくゆっくりふらつき、
//     2小節ごとに半音ずり落ちる（低音は上がるのに旋律は沈む＝焦りと絶望）。最後はスネアの連打でAへ
// ─────────────────────────────────────────────
/** A の刻み：根音・強い一撃（1拍目、4拍目は1オクターブ上）・小節の終わりの経過音 */
const riffA = (r: string, o: string, pass: string): string =>
  `v13 ${r}:2 r:1 v10 ${r}:2 r:1 ${r}:1 r:1 ${r}:1 r:1 ${r}:1 r:1 v13 ${o}:2 v10 ${pass}:2`;
const RA: Record<string, { p1: [string, string, string]; p2: [string, string, string]; tri: [string, string, string] }> = {
  F: { p1: ['f3', 'f4', 'e3'], p2: ['c4', 'c4', 'b3'], tri: ['f2', 'f3', 'e2'] },
  Gb: { p1: ['gb3', 'gb4', 'f3'], p2: ['db4', 'db4', 'c4'], tri: ['gb2', 'gb3', 'f2'] },
  Db: { p1: ['db3', 'db4', 'd3'], p2: ['ab3', 'ab3', 'a3'], tri: ['db2', 'db3', 'd2'] },
  C: { p1: ['c3', 'c4', 'e3'], p2: ['g3', 'g3', 'b3'], tri: ['c2', 'c3', 'e2'] },
};
const BA = ['F', 'F', 'Gb', 'F', 'F', 'F', 'Db', 'C'];
const riffOf = (ch: 'p1' | 'p2' | 'tri'): string =>
  BA.map((c) => {
    const v = RA[c];
    if (!v) throw new Error(`刻みがない：${c}`);
    return riffA(...v[ch]);
  }).join(' | ');
/** B・C の伴奏：16分の刻み（低い音・低い音・高い音・低い音） */
const chug = (lo: string, hi: string): string => `[${lo}:1 ${lo}:1 ${hi}:1 ${lo}:1]4`;
const CHUG: Record<string, [string, string]> = {
  F: ['f2', 'c3'],
  Db: ['db2', 'ab2'],
  C: ['c2', 'g2'],
  Bb: ['bb1', 'f2'],
  D: ['d2', 'a2'],
  Eb: ['eb2', 'bb2'],
  E: ['e2', 'bb2'],
};
const LOW: Record<string, [string, string]> = {
  F: ['f2', 'f3'],
  Db: ['db3', 'ab2'],
  C: ['c3', 'g2'],
  Bb: ['bb2', 'f2'],
  D: ['d3', 'a2'],
  Eb: ['eb3', 'bb2'],
  E: ['e2', 'b2'],
};
const pick = <T,>(m: Record<string, T>, c: string): T => {
  const v = m[c];
  if (v === undefined) throw new Error(`和音がない：${c}`);
  return v;
};
const BB = ['F', 'F', 'Db', 'C', 'Bb', 'C', 'Db', 'F'];
const BC = ['Db', 'Db', 'D', 'D', 'Eb', 'Eb', 'E', 'C'];
const NA_BAR = '@hat n14:2 n14:2 n14:2 n14:2 n14:2 n14:2 @snare n10:2 @hat n14:2';
const NB_BAR = '@hat n14:1 n14:1 n14:1 n14:1 @snare n10:2 @hat n14:1 n14:1 n14:1 n14:1 n14:1 n14:1 @snare n10:2 @hat n14:1 n14:1';
const NB_CRASH = '@crash n12:4 @snare n10:2 @hat n14:1 n14:1 n14:1 n14:1 n14:1 n14:1 @snare n10:2 @hat n14:1 n14:1';
const N_FILL = '@snare n10:2 n10:2 n10:2 n10:2 n10:1 n10:1 n9:1 n9:1 n9:1 n9:1 n8:1 n8:1';

const battleV2: SongData = {
  id: 'battle_v2',
  title: '群れが来る（前の案）',
  note: '通常戦闘（参考音源の作りをもとに作り直し）。パワーコードの刻み、1拍目と4拍目の一撃、全開の16分、半音ずつせり上がる山場。旋律は低く、半音で這う狂った声。約150BPM・前奏1小節＋24小節',
  speed: 6,
  loop: true,
  loopRow: 16,
  instruments: {
    stab: { vol: hold(15, 13, 11, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0), duty: hold(0) },
    fifth: { vol: hold(13, 11, 9, 7, 6, 5, 4, 3, 2, 1, 0), duty: hold(0) },
    mad: { vol: hold(14, 13, 12, 11, 11, 10, 10, 10, 9), duty: looped([2, 2, 2, 2, 1, 1, 1, 1], 0) },
    wail: { vol: hold(...ramp(6, 12, 12), ...ramp(12, 8, 60)), duty: hold(1) },
    chug: { vol: hold(12, 9, 6, 4, 2, 0), duty: hold(0) },
    bass: { vol: hold(...stretch([15], 5), 0) },
    hat: { vol: hold(11, 8, 5, 3, 1, 0) },
    snare: { vol: hold(13, 11, 9, 7, 6, 5, 4, 3, 2, 1, 0), arp: hold(0, -2, -3, -4, -4, -5) },
    crash: { vol: hold(...ramp(12, 0, 30)) },
    hit: {},
  },
  tracks: [
    {
      ch: 'p1',
      inst: 'stab',
      notes: `
        v14 f3:3 f3:3 f3:2 e3:2 eb3:2 d3:2 db3:2
        @stab ${riffOf('p1')}
        @mad v13 ~18,5
        f3:3 f3:3 gb3:2 f3:4 r:2 e3:2 | f3:2 ab3:2 b3:4 bb3:2 a3:2 ab3:4
        ab3:3 ab3:3 a3:2 ab3:4 r:2 g3:2 | c4:4 b3:2 bb3:2 a3:2 ab3:2 g3:4
        f3:3 f3:3 gb3:2 db4:4 c4:2 b3:2 | ~32,4 bb3:6 a3:2 ab3:4 e3:4
        ~18,5 f3:2 gb3:2 f3:2 gb3:2 ab3:2 a3:2 b3:4 | ~45,6 c4:10 ~18,5 b3:2 gb3:2 f3:2
        @wail v13 ~35,3
        ab3:16 | ab3:8 g3:8 | a3:16 | a3:8 ab3:8
        bb3:16 | bb3:8 a3:8 | b3:16 | ~0 @stab c4:2 r:2 c4:2 r:2 e3:2 r:2 c3:4`,
    },
    {
      ch: 'p2',
      inst: 'fifth',
      notes: `
        v11 c4:3 c4:3 c4:2 b3:2 bb3:2 a3:2 ab3:2
        ${riffOf('p2')}
        @chug v13
        ${BB.map((c) => chug(...pick(CHUG, c))).join(' | ')}
        ${BC.slice(0, 7).map((c) => chug(...pick(CHUG, c))).join(' | ')}
        @fifth v11 g3:2 r:2 g3:2 r:2 bb3:2 r:2 e3:4`,
    },
    {
      ch: 'tri',
      inst: 'bass',
      notes: `
        f2:3 f2:3 f2:2 e2:2 eb2:2 d2:2 db2:2
        ${riffOf('tri')}
        ${BB.map((c) => drive(...pick(LOW, c))).join(' | ')}
        ${BC.slice(0, 7).map((c) => octave(...pick(LOW, c))).join(' | ')}
        c2:2 r:2 c2:2 r:2 e2:2 r:2 c2:4`,
    },
    {
      ch: 'noise',
      inst: 'snare',
      notes: `
        v12 n10:3 n10:3 n10:2 n9:1 n9:1 n9:1 n9:1 n8:1 n8:1 n7:1 n7:1
        v10 [${NA_BAR}]8
        v12 ${NB_CRASH} [${NB_BAR}]7
        ${NB_CRASH} [${NB_BAR}]6 ${N_FILL}`,
    },
    {
      ch: 'dpcm',
      inst: 'hit',
      notes: `
        $kick:3 $kick:3 $kick:10
        [$punch:6 $punch:6 $punch:4]8
        [$punch:6 $punch:2 $punch:6 $punch:2]8
        [$punch:4]28 [$punch:2]8`,
    },
  ],
};

// ─────────────────────────────────────────────
// battle_v3「追いつかれる」：戦闘曲の案その1（ディレクターの指示、2026-12-22。聴き比べ用）
//   指示：短調・覚えやすい旋律・規則的に刻む低音とドラム・4小節単位の展開・低音域と電子音・勇壮さより恐怖と切迫と絶望
//   イ短調、約150BPM。前奏2小節＋28小節（くり返しは前奏を抜く）
//   ・A（8小節）：旋律の芯は「ラ・ラ・ド・シ・ラ・ミ」（3＋3＋2の足がもつれるような拍で、最後は必ず落ちる）
//     4小節で問い（Am Am F E）、次の4小節で答え（Am Dm B♭ E）。B♭（半音上の暗い和音）とソ♯で逃げ場をなくす
//   ・B（8小節）：4小節で這い上がり、次の4小節で崩れ落ちる。最後はミのまわりを半音でふるえる
//   ・A2（8小節）：同じ旋律に、パルス2が3度・4度下の声を重ねる（追ってくる足音が増えるように）
//   ・C（4小節）：旋律が低いうめきだけになり、ラとシ♭（半音）がぶつかってふるえる。低音の刻みは止めない
//   旋律のいちばん高い音はラ4（前に「旋律が高すぎる」と言われたので低く保つ）
// ─────────────────────────────────────────────
const V3_BASS: Record<string, [string, string]> = {
  Am: ['a2', 'a3'],
  F: ['f2', 'f3'],
  E: ['e2', 'e3'],
  Dm: ['d2', 'd3'],
  Bb: ['bb2', 'bb3'],
};
const V3_ARP: Record<string, [string, string, string]> = {
  Am: ['e3', 'a3', 'c4'],
  F: ['f3', 'a3', 'c4'],
  E: ['e3', 'g#3', 'b3'],
  Dm: ['f3', 'a3', 'd4'],
  Bb: ['f3', 'bb3', 'd4'],
};
const V3_A = ['Am', 'Am', 'F', 'E', 'Am', 'Dm', 'Bb', 'E'];
const V3_B = ['Dm', 'Am', 'Bb', 'E', 'Dm', 'F', 'E', 'E'];
const v3Bass = (list: string[]): string => list.map((c) => drive(...pick(V3_BASS, c))).join(' | ');
const v3Arp = (list: string[]): string => list.map((c) => `[${arp4(...pick(V3_ARP, c))}]4`).join(' | ');
/** 旋律A：問い4小節・答え4小節 */
const V3_MEL_A = `
  a3:3 a3:3 c4:2 b3:2 a3:2 e3:4 | g#3:2 a3:2 b3:2 c4:2 b3:6 r:2 | c4:3 c4:3 d4:2 c4:2 b3:2 a3:4 | g#3:4 b3:4 e3:8
  a3:3 a3:3 c4:2 b3:2 a3:2 e3:4 | f3:2 e3:2 f3:2 a3:2 d4:6 r:2 | d4:3 d4:3 f4:2 eb4:2 d4:2 bb3:4 | f3:2 e3:2 d#3:2 e3:2 g#3:4 b3:4`;
const V3_BAR = '@hat n14:2 n14:2 @snare n10:2 @hat n14:2 n14:2 n14:2 @snare n10:2 @hat n14:2';

const battleV3: SongData = {
  id: 'battle_v3',
  title: '追いつかれる（12月22日の案）',
  note: '通常戦闘の案その1（ディレクターの指示：短調・覚えやすい旋律・規則的な低音とドラム・4小節単位・低音域・恐怖と切迫と絶望）。「ラ・ラ・ド・シ・ラ・ミ」の落ちていく旋律、休まない8分の低音、最後は半音でふるえるうめき。約150BPM・前奏2小節＋28小節',
  speed: 6,
  loop: true,
  loopRow: 32,
  instruments: {
    lead: { vol: hold(14, 14, 13, 12, 12, 11, 11, 10, 10, 9, 9, 8), duty: hold(1) },
    wail: { vol: hold(...ramp(5, 11, 14), ...ramp(11, 6, 70)), duty: hold(2) },
    arp: { vol: hold(9, 7, 5, 4, 3, 2, 1, 0), duty: hold(0) },
    harm: { vol: hold(10, 10, 9, 9, 8, 8, 7, 7, 6), duty: hold(2) },
    trem: { vol: hold(9, 8, 7, 6), duty: hold(0) },
    bass: { vol: hold(...stretch([15], 9), 0) },
    hat: { vol: hold(9, 6, 4, 2, 1, 0) },
    snare: { vol: hold(13, 11, 9, 7, 6, 5, 4, 3, 2, 1, 0), arp: hold(0, -2, -3, -4, -4, -5) },
    crash: { vol: hold(...ramp(12, 0, 30)) },
    hit: {},
  },
  tracks: [
    {
      ch: 'p1',
      inst: 'lead',
      notes: `
        r:32
        v14 ~10,6 ${V3_MEL_A}
        d4:6 e4:2 f4:4 e4:4 | c4:6 b3:2 a3:4 e4:4 | f4:6 eb4:2 d4:4 bb3:4 | g#4:6 a4:2 g#4:4 e4:4
        a4:3 a4:3 g4:2 f4:2 e4:2 d4:4 | c4:3 c4:3 b3:2 c4:2 a3:2 f3:4 | [f3:2 e3:2 d#3:2 e3:2]2 | ~40,5 e3:16
        ~10,6 ${V3_MEL_A}
        @wail v13 ~38,4 e3:16 | f3:8 e3:8 | d#3:16 | @lead ~10,6 e3:4 r:4 g#3:4 b3:4`,
    },
    {
      ch: 'p2',
      inst: 'trem',
      notes: `
        v8 [a3:1 bb3:1]16
        @arp v11 ${v3Arp(V3_A)}
        ${v3Arp(V3_B)}
        @harm v11 ~10,6
        e3:3 e3:3 a3:2 g#3:2 e3:2 c3:4 | e3:2 e3:2 g#3:2 a3:2 g#3:6 r:2 | a3:3 a3:3 bb3:2 a3:2 g3:2 f3:4 | e3:4 g#3:4 b2:8
        e3:3 e3:3 a3:2 g#3:2 e3:2 c3:4 | d3:2 c3:2 d3:2 f3:2 a3:6 r:2 | bb3:3 bb3:3 d4:2 c4:2 bb3:2 f3:4 | d3:2 c3:2 b2:2 c3:2 e3:4 g#3:4
        @trem v9 ~0 [a3:1 bb3:1]16 [g#3:1 a3:1]8 @arp v11 [${arp4('e3', 'g#3', 'b3')}]4`,
    },
    {
      ch: 'tri',
      inst: 'bass',
      notes: `
        [${drive('a2', 'a3')}]2
        ${v3Bass(V3_A)}
        ${v3Bass(V3_B)}
        ${v3Bass(V3_A)}
        [${drive('a2', 'a3')}]3 ${drive('e2', 'e3')}`,
    },
    {
      ch: 'noise',
      inst: 'hat',
      notes: `
        v11 [n14:2]8 @hat n14:2 n14:2 n14:2 n14:2 @snare n10:1 n10:1 n10:1 n10:1 n9:1 n9:1 n8:1 n8:1
        ${NB_CRASH} [${V3_BAR}]6 ${V3_BAR}
        v12 ${NB_CRASH} [${NB_BAR}]6 ${N_FILL}
        ${NB_CRASH} [${NB_BAR}]7
        v11 @crash n12:16 @hat [n14:2]8 [n14:2]8 ${N_FILL}`,
    },
    {
      ch: 'dpcm',
      inst: 'hit',
      notes: `
        [$punch:4]4 [$punch:4]4
        [$punch:8 $punch:6 $punch:2]8
        [$punch:4]32
        [$punch:4 $punch:4 $punch:2 $punch:2 $punch:4]8
        [$punch:8 $punch:8]3 [$punch:4]4`,
    },
  ],
};

// ─────────────────────────────────────────────
// battle_v4「群れが来る（2つ目）」：2026-12-23まで使っていた戦闘曲（聴き比べ用。ディレクターの指示、2026-12-22。案のときの名前は「止まらない機械」）
//   指示：「追いつかれる」と同じ作りで、もっと旋律を抑えた無機質な感じ
//   イ短調、約150BPM。前奏2小節＋28小節（くり返しは前奏を抜く）
//   ・歌う旋律をやめ、「ラ・ラ・ドシ」の短い信号だけにする。ビブラートも強弱もなし、音は同じ長さでぶつっと切る
//   ・展開は旋律ではなく、4小節ごとに部品を足す・抜くことと、低音が半音ずれることで作る
//   ・A（8小節）：低音のラの連打、16分の機械音（ミ・ラ・シ♭だけ）、信号。後半の4小節で低音がシ♭とソ♯へずれる
//   ・B（8小節）：信号が消え、動かない1つの音が2小節ごとに半音だけずれる。ハイハットは16分
//   ・C（8小節）：パルス1と2がラとシ♭を1つずつ交互に打つ（歯車のかみ合わせ）。後半は1オクターブ下がる
//   ・D（4小節）：低音・バスドラ・機械の打つ音だけを残し、最後の小節で全部がそろって打つ
// ─────────────────────────────────────────────
/** 16分の機械音：低い音のあいだに、2つの音がはさまるだけ */
const v4Cog = (lo: string, a: string, b: string): string => `[${lo}:1 ${lo}:1 ${a}:1 ${lo}:1 ${b}:1 ${lo}:1 ${a}:1 ${lo}:1]2`;
const V4_SIG = 'a3:2 r:4 a3:2 r:4 c4:2 b3:2';
const V4_SIG_END = 'a3:2 r:4 a3:2 r:4 bb3:2 g#3:2';
const V4_LOCK = 'r:2 @press n8:2 @hat n14:2 n14:2';
const V4_BAR = '@hat n14:2 n14:2 @press n8:2 @hat n14:2 n14:2 n14:2 @press n8:2 @hat n14:2';
const V4_BAR16 = '@hat [n14:1]4 @press n8:2 @hat [n14:1]6 @press n8:2 @hat [n14:1]2';

const battleV4: SongData = {
  id: 'battle_v4',
  title: '群れが来る（2つ目）',
  note: '通常戦闘（ディレクターの指示：旋律を抑えた無機質な感じ）。歌う旋律はなく、「ラ・ラ・ドシ」の短い信号と16分の機械音だけ。強弱もゆれもなく、4小節ごとに部品が増えたり減ったりする。約150BPM・前奏2小節＋28小節',
  speed: 6,
  loop: true,
  loopRow: 32,
  instruments: {
    sig: { vol: hold(...stretch([13], 10), 0), duty: hold(0) },
    drone: { vol: hold(9), duty: hold(0) },
    cog: { vol: hold(...stretch([9], 4), 0), duty: hold(0) },
    gear: { vol: hold(...stretch([11], 8), 0), duty: hold(1) },
    bass: { vol: hold(...stretch([15], 8), 0) },
    hat: { vol: hold(9, 5, 2, 0) },
    // 機械が押して（低くつぶれる）、空気が抜ける（高いほうへもどる）「ガシュッ」。音程の聞こえない長い周期のノイズだけを使う
    press: { vol: hold(15, 13, 11, 8, 6, 8, 7, 6, 5, 4, 3, 2, 1, 0), arp: hold(0, -2, -3, -4, -4, 2, 3, 4, 4, 5) },
    hit: {},
  },
  tracks: [
    {
      ch: 'p1',
      inst: 'sig',
      notes: `
        r:32
        v14 ${V4_SIG} | a3:2 r:14 | ${V4_SIG} | ${V4_SIG_END}
        ${V4_SIG} | a3:2 r:14 | bb3:2 r:4 bb3:2 r:4 d4:2 bb3:2 | g#3:2 r:4 g#3:2 r:4 b3:2 g#3:2
        @drone v12 e3:32 | f3:32 | d#3:32 | e3:32
        @gear v13 [a3:2 r:2]16 [a2:2 r:2]16
        r:48 @sig a3:2 r:4 a3:2 r:4 bb3:2 g#3:2`,
    },
    {
      ch: 'p2',
      inst: 'cog',
      notes: `
        r:32
        v14 [${v4Cog('e3', 'a3', 'bb3')}]4
        [${v4Cog('e3', 'a3', 'bb3')}]2 ${v4Cog('f3', 'bb3', 'b3')} ${v4Cog('d#3', 'g#3', 'a3')}
        [${v4Cog('e3', 'a3', 'bb3')}]2 [${v4Cog('f3', 'a3', 'bb3')}]2 [${v4Cog('d#3', 'a3', 'bb3')}]2 [${v4Cog('e3', 'g#3', 'a3')}]2
        @gear v12 [r:2 bb3:2]16 [r:2 bb2:2]16
        r:48 @sig v12 e3:2 r:4 e3:2 r:4 f3:2 d#3:2`,
    },
    {
      ch: 'tri',
      inst: 'bass',
      notes: `
        [a2:2 a3:2]8
        [a2:2 a3:2]15 a2:2 g#3:2
        [a2:2 a3:2]8 [bb2:2 bb3:2]4 [g#2:2 g#3:2]4
        [a2:2 a3:2]8 [bb2:2 bb3:2]8 [g#2:2 g#3:2]8 [a2:2 a3:2]8
        [a2:2 a2:2 a3:2 a2:2]16
        [a2:2 a3:2]12 a2:2 r:4 a2:2 r:4 bb2:2 g#2:2`,
    },
    {
      ch: 'noise',
      inst: 'hat',
      notes: `
        v15 r:16 [n14:2]8
        [${V4_BAR}]8
        [${V4_BAR16}]8
        [${V4_LOCK} ${V4_LOCK}]8
        [r:12 @press n8:4]3 @press n8:2 r:4 n9:2 r:4 n9:2 n9:2`,
    },
    {
      ch: 'dpcm',
      inst: 'hit',
      notes: `
        [$punch:4]8
        [$punch:4]32
        [$punch:4]32
        [$punch:4]32
        [$punch:4]12 $punch:6 $punch:6 $punch:2 $punch:2`,
    },
  ],
};

// ─────────────────────────────────────────────
// escape「眠らない盆地」：最後の脱出イベント（脱出ルートの最後の危機）の曲
//   タイトル曲の作り直しとして、ディレクターがわたした参考音源の解析をもとに作り、ディレクターの指示で脱出の曲にした
//   参考音源から取ったのは「作り」だけ：約150BPM、イ短調（フリギア：シ♭とファの暗い音）、
//   低いラの音がずっと脈打つ、高い音域の16分の短いくり返し、4小節ごとのうねり、最後まで同じ型をくり返す催眠的な構成。
//   旋律・くり返しの音の並びは本作オリジナル（参考音源の音の並びは使っていない）。
//   ・三角波：ラの低音を8分で短く刻む（ラ→上のラ→ミ→上のラ）（9〜10小節目はファ、13〜14小節目はシ♭へ動き、すぐラへ戻る）
//   ・パルス2：12.5%の細い音で「ミ・ファ・ミ・ラ」の16分のくり返し。低音が動いても変えない（和音の色だけが変わる）
//   ・パルス1：最初と最後の4小節は低い4度・5度のうなり（ミとラ）、まん中の8小節は低くゆっくり這う声
//   ・ノイズ：裏拍の小さな刻みと、4小節目ごとに大きくなる風（うねり）。DPCM：バスドラと遠い重い音
// ─────────────────────────────────────────────
const T_OST = 'e5:1 f5:1 e5:1 a4:1 e5:1 f5:1 e5:1 c5:1 e5:1 f5:1 e5:1 a4:1 e5:1 f5:1 e5:1 bb4:1';
const T_OST_END = 'e5:1 f5:1 e5:1 a4:1 f5:1 g5:1 f5:1 c5:1 f5:1 e5:1 f5:1 bb4:1 a4:1 bb4:1 a4:1 g4:1';
const T_CELL = `[${T_OST}]3 ${T_OST_END}`;
const tBass = (r: string, o: string, f: string): string => `${r}:2 ${o}:2 ${f}:2 ${o}:2 ${r}:2 ${o}:2 ${f}:2 ${o}:2`;
const T_FIFTHS = (r: string, f: string): string => `[${r}:2 ${f}:2]4`;
const T_TICK = 'r:2 @hat n14:2 r:2 n14:2 r:2 n14:1 n13:1 r:2 n14:2';
const T_SWELL_BAR = '@swell n7:16';
const T_NOISE_CELL = `${T_TICK} | ${T_TICK} | ${T_TICK} | ${T_SWELL_BAR}`;

const escape: SongData = {
  id: 'escape',
  title: '眠らない盆地',
  note: '最後の脱出イベントの曲（ディレクター指定）。脈打つ低いラ、細い音の16分のくり返し、4小節ごとのうねり。約150BPM・前奏4小節＋16小節',
  speed: 6,
  loop: true,
  loopRow: 64,
  instruments: {
    box: { vol: hold(10, 8, 6, 5, 4, 3, 3, 2), duty: hold(0) },
    buzz: { vol: hold(10, 9, 8, 8, 7, 7, 7, 6, 6, 6, 6, 6), duty: hold(1) },
    voice: { vol: hold(...ramp(2, 9, 24), ...ramp(9, 5, 70)), duty: hold(1) },
    bass: { vol: hold(...stretch([15], 6), 0) },
    hat: { vol: hold(4, 2, 1, 0) },
    swell: { vol: hold(...ramp(0, 8, 92), 0), arp: hold(...ramp(-3, 3, 92)) },
    hit: {},
  },
  tracks: [
    {
      ch: 'p1',
      inst: 'buzz',
      notes: `
        v9 ${T_FIFTHS('e3', 'a3')} | ${T_FIFTHS('e3', 'a3')} | v11 ${T_FIFTHS('e3', 'a3')} | ${T_FIFTHS('e3', 'a3')}
        ${T_FIFTHS('e3', 'a3')} | ${T_FIFTHS('e3', 'a3')} | ${T_FIFTHS('e3', 'a3')} | ${T_FIFTHS('e3', 'a3')}
        @voice v11 ~20,5
        a3:16 | c4:12 b3:4 | bb3:16 | a3:16
        e4:16 | f4:12 e4:4 | d4:8 c4:8 | bb3:16
        @buzz v11 ~0
        ${T_FIFTHS('f3', 'bb3')} | ${T_FIFTHS('f3', 'bb3')} | ${T_FIFTHS('e3', 'a3')} | ${T_FIFTHS('e3', 'a3')}`,
    },
    {
      ch: 'p2',
      inst: 'box',
      notes: `
        r:32 v5 ${T_OST} | v8 ${T_OST_END}
        v10 ${T_CELL} | ${T_CELL} | ${T_CELL} | ${T_CELL}`,
    },
    {
      ch: 'tri',
      inst: 'bass',
      notes: `
        [${tBass('a1', 'a2', 'e2')}]4
        [${tBass('a1', 'a2', 'e2')}]8
        [${tBass('f1', 'f2', 'c2')}]2 [${tBass('a1', 'a2', 'e2')}]2
        [${tBass('bb1', 'bb2', 'f2')}]2 [${tBass('a1', 'a2', 'e2')}]2`,
    },
    { ch: 'noise', inst: 'hat', notes: `v12 ${T_NOISE_CELL} | [${T_NOISE_CELL}]4` },
    {
      ch: 'dpcm',
      inst: 'hit',
      notes: `
        $far:64
        [$far:16 [$kick:16]3]4`,
    },
  ],
};

// ─────────────────────────────────────────────
// ここから残りの7曲（指示書のBGMの一覧の残り。どれも本作オリジナル）
// ─────────────────────────────────────────────
/** 8分の分散和音を1小節（下・中・上・中 ×2） */
const arp8 = (a: string, b: string, c: string): string => `[${a}:2 ${b}:2 ${c}:2 ${b}:2]2`;
const chordsOf = (map: Record<string, [string, string, string]>, list: string[], f: (a: string, b: string, c: string) => string): string =>
  list
    .map((c) => {
      const v = map[c];
      if (!v) throw new Error(`和音がない：${c}`);
      return f(...v);
    })
    .join(' | ');

// ─────────────────────────────────────────────
// indoor「閉じた廊下」：建物内探索。閉塞感、不協和音（ニ調のくずれた響き、約90BPM、16小節で約43秒）
//   パルス2が半音・三全音でぶつかる長い音をゆっくりふくらませ、パルス1はまばらに短い音を落とす。
//   三角波は低いレの持続音で、ときどき半音ずれる。ノイズは水滴ときしみ。DPCMは4小節ごとに遠くの重い音。
// ─────────────────────────────────────────────
const IN_DRIP = '@drip r:5 n15:1 r:10 | r:11 n14:1 r:4 | r:2 n15:1 r:13 | @creak n2:16';
const indoor: SongData = {
  id: 'indoor',
  title: '閉じた廊下',
  note: '建物内探索。閉塞感、不協和音。半音と三全音でぶつかる長い音、まばらに落ちる短い音、水滴ときしみ',
  speed: 10,
  loop: true,
  instruments: {
    tap: { vol: hold(12, 10, 8, 6, 5, 4, 3, 2, 1, 0), duty: hold(1) },
    drone: { vol: hold(...ramp(0, 9, 40), ...stretch([9], 30), ...ramp(9, 6, 60)), duty: hold(2) },
    bass: { vol: hold(15) },
    drip: { vol: hold(6, 3, 1, 0) },
    creak: { vol: hold(...ramp(0, 4, 20), ...ramp(4, 0, 40)), arp: hold(...ramp(0, 3, 60)) },
    hit: {},
  },
  tracks: [
    {
      ch: 'p1',
      inst: 'tap',
      notes: `
        v11 d4:2 r:6 eb4:2 r:6 | r:8 d4:2 r:2 a3:4 | d4:2 r:6 eb4:2 r:2 e4:4 | f4:8 e4:4 eb4:4
        r:16 | d4:2 r:2 d4:2 r:10 | g#3:2 r:6 a3:2 r:6 | bb3:8 a3:8
        v9 d4:2 r:6 eb4:2 r:6 | r:8 f4:2 r:2 e4:4 | eb4:2 r:6 d4:2 r:2 c#4:4 | d4:16
        r:16 | a3:2 r:2 bb3:2 r:2 a3:2 r:6 | r:16 | g#3:8 a3:8`,
    },
    { ch: 'p2', inst: 'drone', notes: 'v12 a3:32 bb3:32 a3:32 ab3:32 a3:32 bb3:32 b3:32 bb3:32' },
    { ch: 'tri', inst: 'bass', notes: '[d3:12 r:20]3 c#3:12 r:20 d3:12 r:20 eb3:12 r:20 d3:12 r:20 c#3:12 r:20' },
    { ch: 'noise', inst: 'drip', notes: `v10 [${IN_DRIP}]4` },
    { ch: 'dpcm', inst: 'hit', notes: '[$thud:64]4' },
  ],
};

// ─────────────────────────────────────────────
// dangerous「すぐそこにいる」：危険な状況。恐怖、混乱（ホ調と三全音、約180BPM、16小節で約21秒）
//   パルス1は三全音を行き来するサイレン（音がすべる）。パルス2は3つの音の形を4拍子の上でくり返すので、
//   強いところが毎回ずれて混乱して聞こえる。4小節ごとに全体が半音ずつ上がる。太鼓も3・3・3・3・4で食い込む。
// ─────────────────────────────────────────────
const DG_NOISE = '@hat n14:1 n14:1 n14:1 @snare n10:1 @hat n14:1 n14:1 @snare n10:2 @hat n14:1 n14:1 n14:1 @snare n10:1 @hat n14:1 @snare n10:1 n10:2';
const dgFig = (a: string, b: string, c: string): string => `[[${a}:1 ${b}:1 ${c}:1]5 ${a}:1]4`;
const dangerous: SongData = {
  id: 'dangerous',
  title: 'すぐそこにいる',
  note: '危険な状況。恐怖、混乱。三全音のサイレン、拍とずれる3つの音のくり返し、4小節ごとに半音ずつせり上がる',
  speed: 5,
  loop: true,
  instruments: {
    siren: { vol: hold(11, 11, 10, 10, 9, 9, 8), duty: hold(2) },
    buzz: { vol: hold(8, 6, 4, 3, 2, 0), duty: hold(0) },
    bass: { vol: hold(...stretch([15], 4), 0) },
    hat: { vol: hold(7, 4, 2, 0) },
    snare: { vol: hold(13, 11, 9, 7, 6, 5, 4, 3, 2, 1, 0), arp: hold(0, -2, -3, -4, -4, -5) },
    hit: {},
  },
  tracks: [
    {
      ch: 'p1',
      inst: 'siren',
      notes: `
        v12 p40 [e4:8 bb3:8]4 | [f4:8 b3:8]4 | [f#4:8 c4:8]4
        g4:4 c#4:4 f#4:4 c4:4 | f4:4 b3:4 e4:4 bb3:4 | eb4:4 a3:4 d4:4 ab3:4 | p0 e4:16`,
    },
    {
      ch: 'p2',
      inst: 'buzz',
      notes: `v11 ${dgFig('e3', 'f3', 'bb3')} ${dgFig('f3', 'f#3', 'b3')} ${dgFig('f#3', 'g3', 'c4')} ${dgFig('e3', 'f3', 'bb3')}`,
    },
    {
      ch: 'tri',
      inst: 'bass',
      notes: `
        [e2:2]8 [e2:2]8 [e2:2]8 [e2:2]4 [f2:2]4
        [f2:2]8 [f2:2]8 [f2:2]8 [f2:2]4 [f#2:2]4
        [f#2:2]8 [f#2:2]8 [f#2:2]8 [f#2:2]4 [g2:2]4
        [g2:2]4 [f#2:2]4 [f2:2]4 [e2:2]4 [eb2:2]4 [d2:2]4 [e2:2]8`,
    },
    { ch: 'noise', inst: 'hat', notes: `v12 [${DG_NOISE}]16` },
    { ch: 'dpcm', inst: 'hit', notes: '[$punch:3 $punch:3 $punch:3 $punch:3 $punch:4]16' },
  ],
};

// ─────────────────────────────────────────────
// safehouse_v1「つかの間の灯」（前の案。聴き比べ用）：安全な拠点。わずかな安堵（ヘ長調、約75BPM、16小節で約51秒）
//   やわらかい50%の音の旋律と、8分の分散和音。三角波はゆったり2分音符。ノイズは小さな焚き火のはぜる音。
//   長調だが、ニ短調・イ短調・ト短調を通って、安心しきれない明るさにした。
// ─────────────────────────────────────────────
const SF_CH: Record<string, [string, string, string]> = {
  F: ['f3', 'a3', 'c4'],
  Am: ['e3', 'a3', 'c4'],
  Bb: ['f3', 'bb3', 'd4'],
  C: ['e3', 'g3', 'c4'],
  Dm: ['f3', 'a3', 'd4'],
  Gm: ['g3', 'bb3', 'd4'],
};
const SF_ROOT: Record<string, [string, string, string]> = {
  F: ['f2', '', ''],
  Am: ['a2', '', ''],
  Bb: ['bb1', '', ''],
  C: ['c2', '', ''],
  Dm: ['d2', '', ''],
  Gm: ['g2', '', ''],
};
const SF_SEQ = ['F', 'Am', 'Bb', 'C', 'F', 'Dm', 'Bb', 'C', 'Dm', 'Am', 'Bb', 'F', 'Gm', 'Am', 'Bb', 'C'];
const safehouseV1: SongData = {
  id: 'safehouse_v1',
  title: 'つかの間の灯（前の案）',
  note: '安全な拠点。わずかな安堵。やわらかい旋律と分散和音、焚き火のはぜる音。長調だが短調を通って安心しきれない',
  speed: 12,
  loop: true,
  instruments: {
    soft: { vol: hold(...ramp(5, 12, 6), ...ramp(12, 8, 40)), duty: hold(2) },
    harp: { vol: hold(10, 8, 7, 6, 5, 4, 3, 3, 2, 2, 1, 1, 0), duty: hold(1) },
    bass: { vol: hold(...stretch([15], 30), 0) },
    fire: { vol: hold(3, 1, 0) },
  },
  tracks: [
    {
      ch: 'p1',
      inst: 'soft',
      notes: `
        v13 ~10,5
        c4:4 f4:4 a4:6 g4:2 | e4:12 r:4 | d4:4 f4:4 bb4:6 a4:2 | g4:12 r:4
        a4:4 c5:4 a4:4 f4:4 | a4:6 g4:2 f4:8 | f4:4 d4:4 f4:4 bb4:4 | g4:8 e4:4 r:4
        f4:6 e4:2 d4:8 | e4:6 d4:2 c4:8 | d4:4 f4:4 bb4:4 a4:4 | a4:12 r:4
        bb4:6 a4:2 g4:8 | a4:6 g4:2 e4:8 | f4:4 g4:4 a4:4 bb4:4 | g4:8 e4:4 c4:4`,
    },
    { ch: 'p2', inst: 'harp', notes: `v12 ${chordsOf(SF_CH, SF_SEQ, arp8)}` },
    { ch: 'tri', inst: 'bass', notes: chordsOf(SF_ROOT, SF_SEQ, (r) => `${r}:7 r:1 ${r}:7 r:1`) },
    { ch: 'noise', inst: 'fire', notes: 'v6 [r:3 n15:1 r:5 n14:1 r:6 | r:7 n15:1 r:2 n13:1 r:5]8' },
  ],
};

// ─────────────────────────────────────────────
// safehouse「終わりの灯」：安全な拠点。物悲しい、終末を告げる（ニ短調、約64BPM、16小節で約60秒）
//   ディレクターの指示で「つかの間の灯」から作り直した。
//   低音はレ→ド♯→ド→シ→シ♭→ラと半音ずつ沈む（嘆きの低音）。パルス2は12.5%の細い音のオルゴールのような分散和音、
//   パルス1はため息のように2つの音で下がる旋律。DPCMの遠い重い音が2小節ごとに鐘のように鳴る（終わりを告げる）。
//   ノイズは小さな焚き火のはぜる音（拠点の名残り）。
// ─────────────────────────────────────────────
const SE_CH: Record<string, [string, string, string]> = {
  Dm: ['d4', 'f4', 'a4'],
  'A/C#': ['c#4', 'e4', 'a4'],
  'Dm/C': ['c4', 'f4', 'a4'],
  'G/B': ['b3', 'd4', 'g4'],
  Bb: ['bb3', 'd4', 'f4'],
  A: ['a3', 'c#4', 'e4'],
  Gm: ['bb3', 'd4', 'g4'],
  'Dm/F': ['a3', 'd4', 'f4'],
  Edim: ['bb3', 'e4', 'g4'],
};
const SE_BASS: Record<string, [string, string, string]> = {
  Dm: ['d3', '', ''],
  'A/C#': ['c#3', '', ''],
  'Dm/C': ['c3', '', ''],
  'G/B': ['b2', '', ''],
  Bb: ['bb2', '', ''],
  A: ['a2', '', ''],
  Gm: ['g2', '', ''],
  'Dm/F': ['f2', '', ''],
  Edim: ['e2', '', ''],
};
const SE_SEQ = ['Dm', 'A/C#', 'Dm/C', 'G/B', 'Bb', 'A', 'Dm', 'A', 'Gm', 'Dm/F', 'Edim', 'A', 'Bb', 'Gm', 'A', 'Dm'];
const safehouse: SongData = {
  id: 'safehouse',
  title: '終わりの灯',
  note: '安全な拠点。物悲しい、終末を告げる。半音ずつ沈む低音、オルゴールのような細い分散和音、ため息の旋律、2小節ごとの遠い鐘',
  night: ['p2'],
  speed: 14,
  loop: true,
  instruments: {
    sigh: { vol: hold(...ramp(3, 11, 10), ...ramp(11, 6, 70)), duty: hold(2) },
    box: { vol: hold(9, 7, 6, 5, 4, 4, 3, 3, 2, 2, 2, 1, 1, 0), duty: hold(0) },
    bass: { vol: hold(15) },
    fire: { vol: hold(3, 1, 0) },
    hit: {},
  },
  tracks: [
    {
      ch: 'p1',
      inst: 'sigh',
      notes: `
        v12 ~12,4
        a4:8 g4:4 f4:4 | e4:12 r:4 | f4:6 e4:2 d4:8 | d4:8 b3:8
        d4:6 f4:2 bb4:8 | a4:6 g4:2 e4:8 | f4:4 e4:4 d4:8 | c#4:12 r:4
        bb4:6 a4:2 g4:8 | a4:6 g4:2 f4:8 | g4:6 f4:2 e4:8 | e4:4 f4:4 e4:4 c#4:4
        d4:6 f4:2 bb4:8 | a4:4 bb4:4 g4:8 | a4:8 g4:4 e4:4 | d4:12 r:4`,
    },
    { ch: 'p2', inst: 'box', notes: `v11 ${chordsOf(SE_CH, SE_SEQ, arp8)}` },
    { ch: 'tri', inst: 'bass', notes: chordsOf(SE_BASS, SE_SEQ, (r) => `${r}:12 r:4`) },
    { ch: 'noise', inst: 'fire', notes: 'v5 [r:3 n15:1 r:12 | r:9 n14:1 r:6]8' },
    { ch: 'dpcm', inst: 'hit', notes: '[$far:32]8' },
  ],
};

// ─────────────────────────────────────────────
// night「灯のない町」：夜間探索。静寂、忍び寄る恐怖（ホ短調、約64BPM、16小節で約60秒）
//   音はほとんど鳴らさない（指示書：夜は音数を減らす）。2小節に1つの低い音と、ときどき落ちる小さな音。
//   ノイズの足音が4小節ごとに少しずつ大きくなり（近づいてくる）、頭に戻るとまた遠くなる。
// ─────────────────────────────────────────────
const night: SongData = {
  id: 'night',
  title: '灯のない町',
  note: '夜間探索。静寂、忍び寄る恐怖。ほとんど鳴らない低い音と小さな音、4小節ごとに近づいてくる足音',
  speed: 14,
  loop: true,
  instruments: {
    chime: { vol: hold(9, 8, 6, 5, 4, 3, 2, 2, 1, 1, 0), duty: hold(2) },
    pad: { vol: hold(...ramp(0, 4, 120), ...ramp(4, 2, 200)), duty: hold(1) },
    bass: { vol: hold(...stretch([15], 12), 0) },
    step: { vol: hold(15, 8, 3, 0) },
    hit: {},
  },
  tracks: [
    {
      ch: 'p1',
      inst: 'chime',
      notes: `
        v11 r:16 | r:8 e4:2 r:6 | r:16 | r:4 f4:2 r:10
        r:16 | r:16 | e4:2 r:2 b3:2 r:10 | r:16
        r:16 | r:8 c4:2 r:6 | r:16 | r:12 b3:4
        r:16 | r:16 | f4:2 r:6 e4:2 r:6 | r:16`,
    },
    { ch: 'p2', inst: 'pad', notes: 'v12 b2:64 c3:64 b2:64 a#2:64' },
    { ch: 'tri', inst: 'bass', notes: '[e2:4 r:28]4 f2:4 r:28 e2:4 r:28 d#2:4 r:28 e2:4 r:28' },
    { ch: 'noise', inst: 'step', notes: 'v5 [n5:1 r:7]8 v8 [n5:1 r:7]8 v11 [n5:1 r:7]8 v14 [n5:1 r:7]8' },
    { ch: 'dpcm', inst: 'hit', notes: '$far:256' },
  ],
};

// ─────────────────────────────────────────────
// despair「ひび割れ」：絶望状態。不安定、精神的圧迫（変ロ短調、約70BPM・もたつく速さ、16小節で約60秒）
//   1行の長さが長い・短いと交互に変わるので、拍がもたつく。旋律は半音ずつずり落ちて落ち着かない。
//   パルス2は旋律を2行遅れで、少し音程をずらしてまねる（ひびの入った二重の声）。低音は全音ずつ沈む。
// ─────────────────────────────────────────────
const despair: SongData = {
  id: 'despair',
  title: 'ひび割れ',
  note: '絶望状態。不安定、精神的圧迫。もたつく拍、半音ずつずり落ちる旋律、音程のずれた二重の声、全音ずつ沈む低音',
  speed: [11, 13],
  loop: true,
  instruments: {
    voice: { vol: hold(...ramp(4, 12, 10), ...ramp(12, 8, 50)), duty: hold(1) },
    crack: { vol: hold(...ramp(3, 10, 10), ...ramp(10, 6, 50)), duty: hold(2), pitch: hold(5, 0) },
    bass: { vol: hold(15) },
    wind: { vol: hold(...ramp(0, 3, 90), ...stretch([3], 40), ...ramp(3, 0, 140)), arp: looped(stretch([0, 1, 2, 1, 0, -1], 20), 0) },
    hit: {},
  },
  tracks: [
    {
      ch: 'p1',
      inst: 'voice',
      notes: `
        v12 ~14,3
        f4:8 e4:8 | eb4:12 d4:4 | db4:8 c4:4 b3:4 | bb3:16
        gb4:8 f4:8 | e4:12 eb4:4 | d4:8 db4:8 | c4:16
        bb4:6 a4:2 ab4:8 | g4:8 gb4:8 | f4:4 e4:4 eb4:4 d4:4 | db4:16
        c4:8 b3:8 | bb3:8 a3:8 | ab3:12 g3:4 | a3:16`,
    },
    { ch: 'p2', inst: 'crack', echoOf: { ch: 'p1', rows: 2, quieter: 4, inst: 'crack' } },
    {
      ch: 'tri',
      inst: 'bass',
      notes: '[bb2:12 r:4 ab2:12 r:4 gb2:12 r:4 e2:12 r:4]2 d2:12 r:4 c2:12 r:4 bb1:12 r:4 c2:12 r:4 d2:12 r:4 e2:12 r:4 f#2:12 r:4 e2:12 r:4',
    },
    { ch: 'noise', inst: 'wind', notes: 'n4:32 n3:32 n5:32 n2:32 n4:32 n3:32 n6:32 n3:32' },
    { ch: 'dpcm', inst: 'hit', notes: '[$far:64]4' },
  ],
};

// ─────────────────────────────────────────────
// gameover「ここで途切れる」：死亡時。喪失、絶望（ハ短調、約64BPM、6小節・くり返さない）
//   低い旋律が半音ずつ沈み、遅れたやまびこがそれを追う。最後は低いドがのび、遠くの重い音で終わる。
// ─────────────────────────────────────────────
const gameover: SongData = {
  id: 'gameover',
  title: 'ここで途切れる',
  note: '死亡時（1回だけ鳴る）。喪失、絶望。半音ずつ沈む低い旋律とやまびこ、最後に遠くの重い音',
  speed: 14,
  loop: false,
  instruments: {
    lament: { vol: hold(...ramp(4, 10, 8), ...ramp(10, 3, 120), ...ramp(3, 0, 80)), duty: hold(2) },
    bass: { vol: hold(15) },
    wind: { vol: hold(...ramp(0, 4, 60), ...ramp(4, 0, 300)) },
    hit: {},
  },
  tracks: [
    { ch: 'p1', inst: 'lament', notes: 'v12 ~12,4 c4:8 b3:8 | bb3:8 a3:4 ab3:4 | g3:16 | ab3:8 g3:4 f#3:4 | g3:32' },
    { ch: 'p2', inst: 'lament', echoOf: { ch: 'p1', rows: 4, quieter: 5 } },
    { ch: 'tri', inst: 'bass', notes: 'c3:16 f2:16 eb2:16 d2:16 c2:24 r:8' },
    { ch: 'noise', inst: 'wind', notes: 'n3:96' },
    { ch: 'dpcm', inst: 'hit', notes: '$thud:64 $far:32' },
  ],
};

// ─────────────────────────────────────────────
// ending「夜明けの国道」：クリア時。生還、余韻（イ短調→ハ長調、約100BPM、16小節で約38秒）
//   イ短調から始まり、最後の4小節でハ長調に落ち着く。旋律は高くしすぎない（いちばん高い音はレ5）。
//   パルス2は8分の分散和音、三角波は歩くような低音、ノイズは小さな刻み。DPCMは8小節ごとに遠い音。
// ─────────────────────────────────────────────
const EN_CH: Record<string, [string, string, string]> = {
  Am: ['a3', 'c4', 'e4'],
  F: ['a3', 'c4', 'f4'],
  C: ['g3', 'c4', 'e4'],
  G: ['g3', 'b3', 'd4'],
  E: ['g#3', 'b3', 'e4'],
  Em: ['g3', 'b3', 'e4'],
};
const EN_ROOT: Record<string, [string, string, string]> = {
  Am: ['a2', 'a3', ''],
  F: ['f2', 'f3', ''],
  C: ['c2', 'c3', ''],
  G: ['g2', 'g3', ''],
  E: ['e2', 'e3', ''],
  Em: ['e2', 'e3', ''],
};
const EN_SEQ = ['Am', 'F', 'C', 'G', 'Am', 'F', 'C', 'E', 'F', 'G', 'Em', 'Am', 'F', 'G', 'C', 'C'];
const ending: SongData = {
  id: 'ending',
  title: '夜明けの国道',
  note: 'クリア時。生還、余韻。イ短調から始まりハ長調に落ち着く旋律、8分の分散和音、歩くような低音',
  speed: 9,
  loop: true,
  instruments: {
    lead: { vol: hold(...ramp(5, 11, 6), ...ramp(11, 8, 40)), duty: hold(2, 2, 2, 1) },
    harp: { vol: hold(8, 7, 6, 5, 4, 3, 3, 2, 2, 1, 0), duty: hold(1) },
    bass: { vol: hold(...stretch([15], 10), 0) },
    hat: { vol: hold(3, 2, 1, 0) },
    hit: {},
  },
  tracks: [
    {
      ch: 'p1',
      inst: 'lead',
      notes: `
        v12 ~10,5
        e4:4 a4:4 c5:6 b4:2 | a4:8 g4:4 f4:4 | e4:4 g4:4 c5:4 d5:4 | b4:12 r:4
        c5:4 b4:4 a4:6 e4:2 | f4:4 a4:4 c5:8 | b4:4 c5:4 g4:8 | g#4:12 r:4
        a4:6 b4:2 c5:8 | d5:6 c5:2 b4:8 | g4:6 a4:2 b4:8 | c5:12 r:4
        a4:4 c5:4 a4:4 f4:4 | g4:4 b4:4 d5:8 | c5:12 b4:2 g4:2 | c5:16`,
    },
    { ch: 'p2', inst: 'harp', notes: `v10 ${chordsOf(EN_CH, EN_SEQ, arp8)}` },
    { ch: 'tri', inst: 'bass', notes: chordsOf(EN_ROOT, EN_SEQ, (r, o) => `${r}:4 ${o}:2 ${r}:2 ${r}:4 ${o}:4`) },
    { ch: 'noise', inst: 'hat', notes: 'v10 [r:2 n13:2]64' },
    { ch: 'dpcm', inst: 'hit', notes: '[$far:128]2' },
  ],
};

// ─────────────────────────────────────────────
// boss_v1「主が目を覚ます（前の案）」（聴き比べ用。版0.4.2で公開したボス曲）：主との戦い（ディレクター追加の曲。イ短調、約112BPM、前奏2小節＋24小節で約51秒）
//   ディレクターがわたした参考音源（3つ目）の解析をもとに作った。参考音源から取ったのは「作り」だけ：
//   約112BPM・1小節約2.1秒の重い「半分の速さ」に聞こえる拍、イ短調（ソ♯の和声的短音階）とラに対するミ♭（三全音）、
//   2小節の重い刻み（呼びかけと、レ→ド♯→ドと半音で下がる答え）のくり返し、低いミだけになる静かな4小節、
//   最後に全部が詰まる山場、という構成。音の並びは本作オリジナル（参考音源の音の並びは使っていない）。
//   ・A（8小節）：パルス1と三角波が同じ重い刻み、パルス2が5度で重ねる。スネアは3拍目だけ（半分の速さに聞こえる）
//   ・B（4小節）：低いミの持続音。パルス2が半音でふるえ、パルス1が低く這う声（戦闘曲と同じ狂った声の音色）
//   ・A'（8小節）：パルス2と三角波が刻み、パルス1が旋律（いちばん高い音はド5）
//   ・C（4小節）：低音が半音ずつ上がり、パルス2は減七の16分、パルス1は長い叫び。スネアの連打で A へ戻る
// ─────────────────────────────────────────────
const BS_CALL = (a: string, tt: string, d: string): string => `${a}:3 ${a}:3 ${a}:2 ${tt}:2 ${d}:2 ${a}:4`;
const BS_ANS = (d: string, cs: string, c: string, b: string, c2: string, e: string): string => `${d}:3 ${cs}:3 ${c}:2 ${b}:2 ${c2}:2 ${e}:4`;
const bsRiff = (o: '1' | '2' | '3'): string => {
  const n = (x: string, k: number): string => `${x}${Number(o) + k}`;
  const call = BS_CALL(n('a', 0), n('eb', 1), n('d', 1));
  const ans = BS_ANS(n('d', 1), n('c#', 1), n('c', 1), n('b', 0), n('c', 1), n('e', 1));
  const turn = `${n('d', 1)}:3 ${n('c#', 1)}:3 ${n('c', 1)}:2 ${n('b', 0)}:2 ${n('bb', 0)}:2 ${n('e', 1)}:2 ${n('e', 0)}:2`;
  return `${call} | ${ans} | ${call} | ${ans} | ${call} | ${ans} | ${call} | ${turn}`;
};
const BS_FIFTH_CALL = 'e3:3 e3:3 e3:2 bb3:2 a3:2 e3:4';
const BS_FIFTH_ANS = 'a3:3 g#3:3 g3:2 f#3:2 g3:2 b3:4';
const BS_NOISE_A = '@hat n13:2 n13:2 n13:2 n13:2 @snare n9:4 @hat n13:2 n13:2';
const BS_KICK_A = '$punch:3 $punch:3 $punch:4 $punch:6';
const bossV1: SongData = {
  id: 'boss_v1',
  title: '主が目を覚ます（前の案）',
  note: '主との戦い（参考音源の作りをもとに作成）。重い半分の速さの拍、三全音と半音で下がる2小節の刻み、低いミだけの静かな4小節、詰まる山場。約112BPM・前奏2小節＋24小節',
  speed: 8,
  loop: true,
  loopRow: 32,
  instruments: {
    growl: { vol: hold(...ramp(0, 12, 90), 12), duty: hold(1) },
    riff: { vol: hold(14, 13, 12, 11, 10, 9, 8, 8, 7, 7, 6), duty: hold(0) },
    fifth: { vol: hold(12, 11, 10, 9, 8, 7, 6, 6, 5), duty: hold(0) },
    mad: { vol: hold(14, 13, 12, 11, 11, 10, 10, 10, 9), duty: looped([2, 2, 2, 2, 1, 1, 1, 1], 0) },
    shiver: { vol: hold(6), duty: hold(0) },
    wail: { vol: hold(...ramp(6, 13, 12), ...ramp(13, 9, 60)), duty: hold(1) },
    arp: { vol: hold(11, 8, 6, 4, 2, 0), duty: hold(0) },
    bass: { vol: hold(...stretch([15], 7), 0) },
    pedal: { vol: hold(15) },
    hat: { vol: hold(12, 9, 6, 4, 2, 1, 0) },
    snare: { vol: hold(14, 12, 10, 8, 7, 6, 5, 4, 3, 2, 1, 0), arp: hold(0, -2, -3, -4, -4, -5) },
    crash: { vol: hold(...ramp(12, 0, 40)) },
    riser: { vol: hold(...ramp(0, 10, 200)), arp: hold(...ramp(0, 8, 250)) },
    hit: {},
  },
  tracks: [
    {
      ch: 'p1',
      inst: 'growl',
      notes: `
        v12 a2:32
        @riff v14 ${bsRiff('2')}
        @mad v10 ~30,4
        b3:6 c4:2 b3:4 g#3:4 | a3:4 g#3:4 f3:4 e3:4 | f3:6 g#3:2 b3:4 d4:4 | c4:8 b3:8
        @mad v13 ~16,5
        e4:6 f4:2 e4:4 d#4:4 | d4:6 c#4:2 c4:4 b3:4 | e4:6 a4:2 g#4:4 f4:4 | ~30,5 e4:12 ~16,5 r:4
        a4:6 bb4:2 a4:4 g#4:4 | f4:6 e4:2 d#4:4 d4:4 | c5:6 b4:2 bb4:4 a4:4 | ~30,5 g#4:8 e4:4 b3:4
        @wail v13 ~30,5
        e4:16 | f4:16 | f#4:16 | g4:8 g#4:8`,
    },
    {
      ch: 'p2',
      inst: 'growl',
      notes: `
        v11 eb3:32
        @fifth v14 [${BS_FIFTH_CALL} | ${BS_FIFTH_ANS}]4
        @shiver v6 [e3:1 f3:1]16 [f3:1 gb3:1]8 [e3:1 f3:1]8
        @riff v13 ${bsRiff('2')}
        @arp v12 [a3:1 c4:1 eb4:1 c4:1]4 | [bb3:1 db4:1 e4:1 db4:1]4 | [b3:1 d4:1 f4:1 d4:1]4 | [c4:1 eb4:1 f#4:1 eb4:1]4`,
    },
    {
      ch: 'tri',
      inst: 'bass',
      notes: `
        a1:2 r:14 a1:2 r:14
        ${bsRiff('1')}
        @pedal e2:4 r:12 e2:4 r:12 f2:4 r:12 e2:4 r:12
        @bass ${bsRiff('1')}
        [a1:2 a2:2]4 | [bb1:2 bb2:2]4 | [b1:2 b2:2]4 | c2:2 c3:2 c#2:2 c#3:2 d2:2 d3:2 eb2:2 e2:2`,
    },
    {
      ch: 'noise',
      inst: 'riser',
      notes: `
        v11 n3:32
        v11 @crash n12:4 @hat n13:2 n13:2 @snare n9:4 @hat n13:2 n13:2 [${BS_NOISE_A}]7
        v7 @crash n12:8 @snare n9:8 | [r:8 @snare n9:8]3
        v11 @crash n12:4 @hat n13:2 n13:2 @snare n9:4 @hat n13:2 n13:2 [${BS_NOISE_A}]7
        v12 ${NB_CRASH} [${NB_BAR}]2 ${N_FILL}`,
    },
    {
      ch: 'dpcm',
      inst: 'hit',
      notes: `
        $thud:16 $thud:16
        $thud:16 [${BS_KICK_A}]7
        $thud:32 $far:32
        $thud:16 [${BS_KICK_A}]7
        [$punch:2]32`,
    },
  ],
};

// ─────────────────────────────────────────────
// boss_v2「逃がさない」：2026-12-23まで使っていた主との戦いの曲（聴き比べ用。ディレクターの指示、2026-12-22）
//   指示：ハードロック調のリズム・メロディは抑えて単調・反復ビート・ホラー色を強く。参考音源は使っていない（音の並びは本作オリジナル）
//   ホ短調、約129BPM。前奏2小節＋24小節（くり返しは前奏を抜く）
//   ・歌う旋律はなく、1小節の刻み（ミを詰めた音で打ち、ソとシ♭＝三全音へ引っかかる）をしつこくくり返す
//     パルス1＝根音、パルス2＝5度、三角波＝同じ根音で、ゆがんだギターの代わりにする
//   ・ドラムはロックの型：2拍目と4拍目に重いスネア、足は1拍目・2拍目の裏・3拍目の裏
//   ・A（8小節）刻み → B（8小節）前半は半音上へずれ、後半は元の高さに戻って、上で半音がふるえる
//   ・C（4小節）刻みが止まり、足音のようなビートと、半音で這ううめきだけが残る → D（4小節）馬が駆けるような連打で戻る
// ─────────────────────────────────────────────
/** 刻みの和音：[パルス1の根音, パルス2の5度, 三角波] */
const B2_CH: Record<string, [string, string, string]> = {
  Eb: ['eb3', 'bb3', 'eb2'],
  E: ['e3', 'b3', 'e2'],
  F: ['f3', 'c4', 'f2'],
  'F#': ['f#3', 'c#4', 'f#2'],
  G: ['g3', 'd4', 'g2'],
  Ab: ['ab3', 'eb4', 'ab2'],
  A: ['a3', 'e4', 'a2'],
  Bb: ['bb3', 'f4', 'bb2'],
  B: ['b3', 'f#4', 'b2'],
};
/** 刻みの書き方：「E!2」＝鳴らす、「E.1」＝詰めて短く打つ、「r2」＝休み（数字は行数） */
const b2Riff = (ch: 0 | 1 | 2, riff: string): string =>
  riff
    .trim()
    .split(/\s+/)
    .map((t) => {
      if (t.startsWith('r')) return `r:${t.slice(1)}`;
      const m = /^([A-G][b#]?)([!.])(\d+)$/.exec(t);
      if (!m) throw new Error(`刻みの書き方：${t}`);
      return `@${m[2] === '!' ? 'pow' : 'mute'} ${pick(B2_CH, m[1] ?? '')[ch]}:${m[3]}`;
    })
    .join(' ');
const B2_E = 'E!2 E.1 E.1 r2 E.2 G!2 E.2 r2 Bb!2';
const B2_E_END = 'E!2 E.1 E.1 r2 E.2 F!3 r1 Eb!3 r1';
const B2_F = 'F!2 F.1 F.1 r2 F.2 Ab!2 F.2 r2 B!2';
const B2_F_END = 'F!2 F.1 F.1 r2 F.2 F#!3 r1 E!3 r1';
const B2_RUN = (c: string): string => `${c}!2 ${c}.1 ${c}.1 [${c}.2 ${c}.1 ${c}.1]3`.replace(/\[(.*)\]3/, '$1 $1 $1');
const B2_FALL = 'Bb!3 r1 A!3 r1 F!3 r1 Eb!3 r1';
const B2_A = `${B2_E} ${B2_E} ${B2_E} ${B2_E_END}`;
const B2_B = `${B2_F} ${B2_F} ${B2_F} ${B2_F_END}`;
const B2_STOP = 'E!4 r12';
const B2_D = `${B2_RUN('E')} ${B2_RUN('E')} ${B2_RUN('F')} ${B2_FALL}`;
const B2_BEAT = '@hat n13:2 n13:2 @snare n8:2 @hat n13:2 n13:2 n13:2 @snare n8:2 @hat n13:2';
const B2_BEAT_CRASH = '@crash n11:4 @snare n8:2 @hat n13:2 n13:2 n13:2 @snare n8:2 @hat n13:2';
const B2_KICK = '$punch:6 $punch:4 $punch:6';

const bossV2: SongData = {
  id: 'boss_v2',
  title: '逃がさない（前の案）',
  note: '主との戦い（ディレクターの指示：ハードロック調のリズム・メロディは抑えて単調・反復ビート・ホラー色を強く）。詰めた音の低い刻みを1小節ごとにくり返し、三全音に引っかかる。2拍目と4拍目に重いスネア。途中で刻みが止まり、ビートと半音で這ううめきだけになる。約129BPM・前奏2小節＋24小節',
  speed: 7,
  loop: true,
  loopRow: 32,
  instruments: {
    pow: { vol: hold(15, 15, 14, 13, 13, 12, 11, 11, 10, 10, 9, 9, 8), duty: hold(1) },
    mute: { vol: hold(13, 11, 7, 4, 2, 0), duty: hold(1) },
    powb: { vol: hold(...stretch([15], 12), 0) },
    muteb: { vol: hold(...stretch([15], 5), 0) },
    shiver: { vol: hold(8, 7, 6, 5, 4), duty: hold(0) },
    creep: { vol: hold(...ramp(3, 11, 24), ...ramp(11, 6, 80)), duty: hold(2) },
    hat: { vol: hold(9, 6, 4, 2, 1, 0) },
    snare: { vol: hold(15, 14, 12, 10, 8, 7, 6, 5, 4, 3, 2, 1, 0), arp: hold(2, 0, -1, -2, -2, -3) },
    crash: { vol: hold(...ramp(13, 0, 34)) },
    breath: { vol: hold(...ramp(0, 7, 50), ...ramp(7, 0, 50)) },
    hit: {},
  },
  tracks: [
    {
      ch: 'p1',
      inst: 'pow',
      notes: `
        v14 r:16 ${b2Riff(0, B2_E_END)}
        [${b2Riff(0, B2_A)}]2
        ${b2Riff(0, B2_B)} ${b2Riff(0, B2_A)}
        [${b2Riff(0, B2_STOP)}]4
        ${b2Riff(0, B2_D)}`,
    },
    {
      ch: 'p2',
      inst: 'pow',
      notes: `
        v12 r:16 ${b2Riff(1, B2_E_END)}
        [${b2Riff(1, B2_A)}]2
        ${b2Riff(1, B2_B)}
        @shiver v11 [bb3:1 b3:1]24 [a3:1 bb3:1]8
        @creep v12 ~22,3 bb3:16 | a3:16 | bb3:16 | b3:16
        ~0 v12 ${b2Riff(1, B2_D)}`,
    },
    {
      ch: 'tri',
      inst: 'powb',
      notes: `
        r:16 ${b2Riff(2, B2_E_END)}
        [${b2Riff(2, B2_A)}]2
        ${b2Riff(2, B2_B)} ${b2Riff(2, B2_A)}
        [${b2Riff(2, B2_STOP)}]4
        ${b2Riff(2, B2_D)}`.replace(/@pow /g, '@powb ').replace(/@mute /g, '@muteb '),
    },
    {
      ch: 'noise',
      inst: 'hat',
      notes: `
        v12 [n13:4]4 [n13:4]2 @snare n8:2 n8:2 n8:1 n8:1 n7:1 n7:1
        v14 [${B2_BEAT_CRASH} [${B2_BEAT}]3]4
        v12 [@breath n4:16]3 @hat [n13:4]4
        v14 ${B2_BEAT_CRASH} [${B2_BEAT}]2 @snare [n8:2 n8:1 n8:1]4`,
    },
    {
      ch: 'dpcm',
      inst: 'hit',
      notes: `
        $punch:6 $punch:4 $punch:6 $punch:4 $punch:4 $punch:4 $punch:4
        [${B2_KICK}]16
        [$punch:6 $thud:10]4
        [${B2_KICK}]3 [$punch:4]4`,
    },
  ],
};

// ─────────────────────────────────────────────
// battle_v5「追いつかれる（旋律あり）」：battle の1つ前の案（聴き比べ用。ディレクターの4つ目の参考音源の解析をもとにした、ゲームボーイ風の音源のための曲）
//   参考音源は市販のゲームの曲なので、音の並びは写していない。取ったのは「作り」だけ：
//   約129BPM、16分の刻みが最後まで止まらない、4小節のまとまりを積む、強弱をほとんどつけない、低めの音が中心。
//   旋律・和音の進み方・低音の型・調（ニ短調にミ♭とソ♯を混ぜる）は本作オリジナル。
//   ・前奏2小節 → A（8小節）：短く呼びかける旋律 → B（8小節）：長くのびる旋律
//     → C（4小節）：全部の音がそろって半音ずつ這い上がる → D（4小節）：16分の震えを、もう1つのパルスが遅れて追いかける
//   ・波形メモリ：「タンタタ」と走る低音。パルス2：低い16分の分散和音。ノイズ：16分の刻みと2・4拍の打ちこみ
// ─────────────────────────────────────────────
const PU_CH: Record<string, [string, string, string, string]> = {
  // 低音・上の低音・分散和音の3つ目と5つ目
  Dm: ['d2', 'd3', 'f3', 'a3'],
  Bb: ['bb2', 'bb2', 'd3', 'f3'],
  A: ['a2', 'a2', 'c#3', 'e3'],
  Gm: ['g2', 'g2', 'bb2', 'd3'],
  Eb: ['eb2', 'eb3', 'g3', 'bb3'],
  C: ['c3', 'c3', 'e3', 'g3'],
  E: ['e2', 'e3', 'g#3', 'b3'],
};
const PU_A = ['Dm', 'Dm', 'Bb', 'A', 'Dm', 'Gm', 'Eb', 'A'];
const PU_B = ['Bb', 'C', 'Dm', 'Dm', 'Eb', 'Eb', 'A', 'A'];
const puBass = (list: string[]): string =>
  list
    .map((c) => {
      const [lo, hi] = pick(PU_CH, c);
      return `@bass ${lo}:2 @run ${lo}:1 ${lo}:1 @bass ${hi}:2 @run ${lo}:1 ${lo}:1 @bass ${lo}:2 @run ${lo}:1 ${lo}:1 @bass ${hi}:2 ${lo}:2`;
    })
    .join(' | ');
/** 16分の分散和音：根音のまわりを3・3・2・3・3・2で回る */
const puArp = (list: string[]): string =>
  list
    .map((c) => {
      const [, r, t, f] = pick(PU_CH, c);
      return `[${f}:1 ${r}:1 ${t}:1 ${f}:1 ${r}:1 ${t}:1 ${f}:1 ${t}:1]2`;
    })
    .join(' | ');
/** C：全員でそろって打つ型。x＝土台の音、h＝半音上、t＝三全音下、f＝4度下 */
const puRiff = (x: string, h: string, t: string, f: string): string => `${x}:2 ${x}:1 ${x}:1 ${h}:2 ${x}:2 ${t}:2 ${f}:2 ${x}:2 ${h}:2`;
const PU_TREM = 'a4:1 bb4:1 a4:1 e4:1 a4:1 bb4:1 a4:1 f4:1 a4:1 bb4:1 a4:1 e4:1 bb4:1 a4:1 g#4:1 a4:1';
const PU_TREM2 = 'bb4:1 b4:1 bb4:1 f4:1 bb4:1 b4:1 bb4:1 g4:1 bb4:1 b4:1 bb4:1 f4:1 b4:1 bb4:1 a4:1 bb4:1';
const PU_BEAT = '@hat n14:1 n14:1 n14:1 n14:1 @snare n9:2 @hat n14:1 n14:1 n14:1 n14:1 n14:1 n14:1 @snare n9:2 @hat n14:1 n14:1';
const PU_FILL = '@hat n14:1 n14:1 n14:1 n14:1 @snare n9:2 @hat n14:1 n14:1 @snare n10:1 n10:1 n9:1 n9:1 n8:1 n8:1 n7:1 n7:1';
const PU_KICK = '$punch:6 $punch:2 $punch:3 $punch:5';

const battleV5: SongData = {
  id: 'battle_v5',
  title: '追いつかれる（旋律あり）',
  note: '旋律のある1つ目の案（ディレクターの4つ目の参考音源の「作り」をもとにしたオリジナル）。止まらない16分の刻みと走る低音の上で、短調の旋律が追い立てる。約129BPM・前奏2小節＋24小節',
  speed: 7,
  loop: true,
  loopRow: 32,
  instruments: {
    call: { vol: hold(...ramp(14, 9, 30)), duty: hold(1) },
    cry: { vol: hold(...ramp(13, 9, 70)), duty: hold(2) },
    riff: { vol: hold(...ramp(14, 6, 12)), duty: hold(1) },
    trem: { vol: hold(...ramp(12, 7, 7)), duty: hold(0) },
    arp: { vol: hold(...ramp(11, 5, 7)), duty: hold(1) },
    bass: { vol: hold(...stretch([15], 11), 0) },
    run: { vol: hold(...stretch([15], 5), 0) },
    hat: { vol: hold(8, 5, 2, 0) },
    snare: { vol: hold(...ramp(15, 1, 12), 0), arp: hold(2, 0, 0, -1) },
    hit: {},
  },
  tracks: [
    {
      ch: 'p1',
      inst: 'call',
      notes: `
        r:16 | r:8 @riff v11 a3:2 bb3:2 b3:2 c#4:2
        @call v10 r:2 d4:2 f4:3 r:1 e4:2 f4:2 d4:4 | r:2 d4:2 g#4:3 r:1 a4:6 r:2
        r:2 bb4:2 a4:3 r:1 f4:2 e4:2 f4:4 | c#4:6 e4:2 g4:4 e4:2 c#4:2
        r:2 d4:2 f4:3 r:1 e4:2 f4:2 d4:4 | r:2 d4:2 bb4:3 r:1 a4:6 g4:2
        r:2 eb4:2 g4:3 r:1 bb4:4 a4:2 g4:2 | a4:8 g#4:2 a4:2 c#5:4
        @cry v9 d5:12 c5:2 bb4:2 | c5:12 bb4:2 g4:2 | a4:6 f4:2 a4:4 d5:4 | a4:8 g#4:8
        g4:6 eb4:2 g4:4 bb4:4 | bb4:8 a4:4 g4:4 | a4:6 g4:2 e4:4 c#4:4 | @call v10 a4:2 r:2 a4:2 r:2 bb4:2 r:2 c#5:2 r:2
        @riff v11 ${puRiff('d4', 'eb4', 'g#3', 'a3')} | ${puRiff('eb4', 'e4', 'a3', 'bb3')} | ${puRiff('e4', 'f4', 'bb3', 'b3')} | ${puRiff('f4', 'f#4', 'b3', 'c4')}
        @trem v11 ${PU_TREM} | ${PU_TREM2} | ${PU_TREM} | @riff v11 a4:2 r:4 a4:2 r:4 g#4:2 c#4:2`,
    },
    {
      ch: 'p2',
      inst: 'arp',
      notes: `
        v11 ${puArp(['Dm', 'Dm'])}
        ${puArp(PU_A)}
        ${puArp(PU_B)}
        @riff v11 ${puRiff('a3', 'bb3', 'd3', 'e3')} | ${puRiff('bb3', 'b3', 'eb3', 'f3')} | ${puRiff('b3', 'c4', 'e3', 'f#3')} | ${puRiff('c4', 'c#4', 'f3', 'g3')}
        @trem v7 r:3 ${PU_TREM} ${PU_TREM2} a4:1 bb4:1 a4:1 e4:1 a4:1 bb4:1 a4:1 f4:1 a4:1 bb4:1 a4:1 e4:1 bb4:1 | @riff v12 e4:2 r:4 e4:2 r:4 d4:2 g3:2`,
    },
    {
      ch: 'tri',
      inst: 'bass',
      notes: `
        ${puBass(['Dm', 'Dm'])}
        ${puBass(PU_A)}
        ${puBass(PU_B)}
        ${puRiff('d3', 'eb3', 'g#2', 'a2')} | ${puRiff('eb3', 'e3', 'a2', 'bb2')} | ${puRiff('e3', 'f3', 'bb2', 'b2')} | ${puRiff('f3', 'f#3', 'b2', 'c3')}
        ${puBass(['A', 'Bb', 'A'])} | @bass a2:2 r:4 a2:2 r:4 g#2:2 a2:2`,
    },
    {
      ch: 'noise',
      inst: 'hat',
      notes: `
        v15 [n14:1]16 ${PU_FILL}
        [${PU_BEAT}]7 ${PU_FILL}
        [${PU_BEAT}]7 ${PU_FILL}
        [${PU_BEAT}]3 ${PU_FILL}
        [${PU_BEAT}]3 @snare n9:2 r:4 n9:2 r:4 n9:1 n9:1 n8:1 n8:1`,
    },
    {
      ch: 'dpcm',
      inst: 'hit',
      notes: `
        [$punch:4]8
        [${PU_KICK}]23
        $punch:6 $punch:6 $punch:4`,
    },
  ],
};

// ─────────────────────────────────────────────
// battle「追いつかれる」：通常戦闘（ディレクターの指示、2026-12-23：もっと無機質に。旋律・怖さ・曲の流れを直す）
//   歌う旋律も和音の進みもない。低いレの上で、機械が同じ動きをくり返し、半音（ミ♭・ド♯）と三全音（ソ♯）だけが濁る。
//   ・前奏2小節：低音と太鼓だけ
//   ・A（8小節）：3つの音の型が16分で回る。4拍子と合わないので、かみ合いが毎回ずれる。パルス1は同じ音の短い信号だけ
//   ・B（8小節）：動かない1つの音。2小節ごとに、土台が半音だけずれる。回る型は5つの音になる
//   ・C（4小節）：2つのパルスが1つずつ交互に打ち、1小節ごとに半音せり上がる
//   ・D（4小節）：全部の音が1つの足音になる。間隔が 8・8・6・6・4・4・3・3・2・2・2・2・1… と詰まっていく
//   ・E（2小節）：音が消える。遠い太鼓と、信号が1回だけ。頭にもどる
// ─────────────────────────────────────────────
/** 低音の1小節。x＝低い音、y＝1オクターブ上 */
const p2Bass = (x: string, y: string): string => `[@long ${x}:2 @short ${y}:1 ${x}:1 r:1 ${x}:1 @long ${y}:2]2`;
/** D：だんだん詰まる足音（4小節＝64行）。長さが6以上の音は、鳴ったあとを休みにする */
const P2_STEPS = [8, 8, 6, 6, 4, 4, 3, 3, 2, 2, 2, 2, ...Array.from({ length: 14 }, () => 1)];
const p2Steps = (note: string): string => P2_STEPS.map((n) => (n > 3 ? `${note}:3 r:${n - 3}` : `${note}:${n}`)).join(' ');
const P2_KICK = '$punch:3 $punch:3 $punch:2 $punch:4 $punch:4';
const P2_LOCK = '@tick n13:2 n13:2 @stamp n7:2 @tick n13:2 n13:2 n13:2 @stamp n7:2 @tick n13:2';
const P2_LOCK16 = '@tick [n13:1]4 @stamp n7:2 @tick [n13:1]6 @stamp n7:2 @tick [n13:1]2';

const battle: SongData = {
  id: 'battle',
  title: '追いつかれる',
  note: '通常戦闘（ディレクターの指示：もっと無機質に）。歌う旋律はなく、同じ音の信号と、かみ合わない機械のくり返しだけ。最後は足音の間隔が詰まり、追いつかれた瞬間に音が消える。約139BPM・前奏2小節＋26小節',
  speed: [6, 7],
  loop: true,
  loopRow: 32,
  instruments: {
    sig: { vol: hold(...stretch([12], 5), 0), duty: hold(0) },
    drone: { vol: hold(8), duty: hold(0) },
    cog: { vol: hold(...stretch([9], 4), 0), duty: hold(0) },
    gear: { vol: hold(...stretch([11], 5), 0), duty: hold(1) },
    step: { vol: hold(...ramp(14, 3, 12), 0), duty: hold(1) },
    long: { vol: hold(...stretch([15], 10), 0) },
    short: { vol: hold(...stretch([15], 5), 0) },
    tick: { vol: hold(7, 4, 2, 0) },
    // 重いものが押しつぶす、低く短い音
    stamp: { vol: hold(...ramp(15, 1, 11), 0), arp: hold(1, 0, -1, -2, -3) },
    hit: {},
  },
  tracks: [
    {
      ch: 'p1',
      inst: 'sig',
      notes: `
        r:32
        v13 [d4:1 r:1 d4:1 r:13]4
        [d4:1 r:1 d4:1 r:5 d4:1 r:1 d4:1 r:5]3 d4:1 r:1 d4:1 r:5 eb4:1 r:1 eb4:1 r:5
        @drone v12 g#3:64 a3:32 g#3:32
        @gear v12 [d4:1 r:1]8 [eb4:1 r:1]8 [e4:1 r:1]8 [f4:1 r:1]8
        @step v13 ${p2Steps('d4')}
        r:16 @sig v9 d4:1 r:1 d4:1 r:13`,
    },
    {
      ch: 'p2',
      inst: 'cog',
      notes: `
        r:32
        v14 [d3:1 a3:1 g#3:1]42 r:2
        [d3:1 g#3:1 d3:1 eb3:1 a3:1]12 r:4 [c#3:1 g#3:1 c#3:1 d3:1 a3:1]6 r:2 [d3:1 g#3:1 d3:1 eb3:1 a3:1]6 r:2
        @gear v11 [r:1 g#3:1]8 [r:1 a3:1]8 [r:1 bb3:1]8 [r:1 b3:1]8
        @step v11 ${p2Steps('g#3')}
        r:32`,
    },
    {
      ch: 'tri',
      inst: 'long',
      notes: `
        [${p2Bass('d2', 'd3')}]2
        [${p2Bass('d2', 'd3')}]8
        [${p2Bass('d2', 'd3')}]2 [${p2Bass('eb2', 'eb3')}]2 [${p2Bass('c#2', 'c#3')}]2 [${p2Bass('d2', 'd3')}]2
        ${p2Bass('d2', 'd3')} ${p2Bass('eb2', 'eb3')} ${p2Bass('e2', 'e3')} ${p2Bass('f2', 'f3')}
        @short ${p2Steps('d3')}
        r:32`,
    },
    {
      ch: 'noise',
      inst: 'tick',
      notes: `
        v15 r:16 [n13:2]8
        [${P2_LOCK}]8
        [${P2_LOCK16}]8
        [${P2_LOCK16}]4
        @stamp ${p2Steps('n7')}
        r:32`,
    },
    {
      ch: 'dpcm',
      inst: 'hit',
      notes: `
        [${P2_KICK}]2
        [${P2_KICK}]8
        [${P2_KICK}]8
        [$punch:4]16
        ${P2_STEPS.map((n) => `$punch:${n}`).join(' ')}
        $far:16 $far:16`,
    },
  ],
};

// ─────────────────────────────────────────────
// boss「のしかかる」：主との戦い（ディレクターの指示、2026-12-23：メロディは無し・怖さと雰囲気・速さと曲の流れ・もっと無機質に）
//   ディレクターの3つ目の参考音源（市販のゲームの曲）からは「作り」だけを取った：約113BPMで、半小節ごとに重く落ちる「半分の速さ」、
//   途中で沈む静かな部分、最後の山場。音の並び・調（ヘ短調の土台にシの三全音）・構成は本作オリジナル。
//   ・前奏2小節：遠い太鼓と、うなり
//   ・A（8小節）：巨大な機械が半小節ごとに落ちる。前半は、7つで1回りする歯車が裏で回り、拍とずれ続ける。後半は三全音の濁りが重なる
//   ・B（4小節）：機械が止まる。低い音が1つ残り、ときどき音がする
//   ・C（8小節）：また落ちはじめる。落ちる間隔が 8 → 7 → 6 → 5 と縮み、そのたびに半音上がる
//   ・D（4小節）：半音の濁りがすき間を埋め、土台が半音ずつ8段沈んで、頭の高さに戻る
// ─────────────────────────────────────────────
const b3Rest = (n: number): string => (n > 0 ? `r:${n} ` : '');
/** 1回の「落ちる」。n＝次に落ちるまでの行数 */
const b3Drop = (x: string, n: number): string => `@slab ${x}:3 ${b3Rest(n - 5)}@click ${x}:1 ${x}:1`;
const B3_GAPS: readonly (readonly [gap: number, times: number, p1: string, p2: string, low: string])[] = [
  [8, 4, 'f3', 'b3', 'f2'],
  [7, 4, 'f#3', 'c4', 'f#2'],
  [6, 6, 'g3', 'c#4', 'g2'],
  [5, 6, 'g#3', 'd4', 'g#2'],
];
const b3Close = (f: (g: (typeof B3_GAPS)[number]) => string): string => B3_GAPS.map((g) => `[${f(g)}]${g[1]}`).join(' ');
/** D：沈む土台（パルス1の2つの音、パルス2、低音） */
const B3_SINK: readonly (readonly [string, string, string, string])[] = [
  ['c4', 'c#4', 'f#3', 'c3'],
  ['b3', 'c4', 'f3', 'b2'],
  ['bb3', 'b3', 'e3', 'bb2'],
  ['a3', 'bb3', 'eb3', 'a2'],
  ['ab3', 'a3', 'd3', 'ab2'],
  ['g3', 'ab3', 'c#3', 'g2'],
  ['f#3', 'g3', 'c3', 'f#2'],
  ['f3', 'f#3', 'b2', 'f2'],
];
const B3_NOISE = (n: number): string => `@slam n5:3 @tick ${Array.from({ length: n - 3 }, () => 'n12:1').join(' ')}`;

const boss: SongData = {
  id: 'boss',
  title: 'のしかかる',
  note: '主との戦い（ディレクターの指示：メロディは無し・もっと無機質に）。巨大な機械が半小節ごとに落ちてくる。途中で一度止まり、また落ちはじめると間隔が縮んでいく。約113BPM・前奏2小節＋24小節',
  speed: 8,
  loop: true,
  loopRow: 32,
  instruments: {
    slab: { vol: hold(...ramp(15, 8, 20), 0), duty: hold(2) },
    click: { vol: hold(...stretch([10], 3), 0), duty: hold(0) },
    gear: { vol: hold(...stretch([9], 4), 0), duty: hold(0) },
    grind: { vol: hold(9), duty: hold(0) },
    drone: { vol: hold(8), duty: hold(0) },
    slabb: { vol: hold(...stretch([15], 21), 0) },
    clickb: { vol: hold(...stretch([15], 5), 0) },
    hum: { vol: hold(15) },
    tick: { vol: hold(6, 4, 2, 0) },
    // 重いものが落ちて、つぶれる
    slam: { vol: hold(...ramp(15, 1, 20), 0), arp: hold(3, 1, 0, -1, -2, -3) },
    air: { vol: hold(...ramp(0, 7, 60), ...ramp(7, 0, 50)) },
    hit: {},
  },
  tracks: [
    {
      ch: 'p1',
      inst: 'slab',
      notes: `
        v11 r:32
        [[${b3Drop('f3', 8)}]7 ${b3Drop('f#3', 8)}]2
        @drone v11 f#3:32 f3:32
        @slab v11 ${b3Close((g) => b3Drop(g[2], g[0]))} @click g#3:1 g#3:1
        @grind v10 ${B3_SINK.map(([a1, b1]) => `[${a1}:1 ${b1}:1]4`).join(' ')}`,
    },
    {
      ch: 'p2',
      inst: 'gear',
      notes: `
        r:32
        v12 [b3:1 r:1 b3:1 r:2 c4:1 r:1]9 r:1
        @slab v10 [${b3Drop('b3', 8)}]7 ${b3Drop('c4', 8)}
        @click v11 [r:10 c4:1 r:5]2 [r:6 b3:1 r:1 b3:1 r:7]2
        @slab v10 ${b3Close((g) => b3Drop(g[3], g[0]))} @click d4:1 d4:1
        @slab v10 ${B3_SINK.map(([, , t]) => b3Drop(t, 8)).join(' ')}`,
    },
    {
      ch: 'tri',
      inst: 'slabb',
      notes: `
        @hum f2:32
        ${`[[${b3Drop('f2', 8)}]7 ${b3Drop('f#2', 8)}]2`.replace(/@slab /g, '@slabb ').replace(/@click /g, '@clickb ')}
        @hum f2:32 e2:32
        ${b3Close((g) => b3Drop(g[4], g[0])).replace(/@slab /g, '@slabb ').replace(/@click /g, '@clickb ')} @clickb g#2:1 g#2:1
        ${B3_SINK.map(([, , , l]) => `@slabb ${l}:3 @clickb ${l}:1 ${l}:1 ${l}:1 ${l}:1 ${l}:1`).join(' ')}`,
    },
    {
      ch: 'noise',
      inst: 'tick',
      notes: `
        v13 [@air n4:16]2
        v15 [${B3_NOISE(8)}]16
        v13 [@air n4:16]4
        v15 ${b3Close((g) => B3_NOISE(g[0]))} @tick n12:1 n12:1
        [${B3_NOISE(8)}]8`,
    },
    {
      ch: 'dpcm',
      inst: 'hit',
      notes: `
        $far:16 $far:16
        [$punch:6 $punch:2]16
        [$far:16]4
        ${b3Close((g) => `$punch:${g[0]}`)} $punch:1 $punch:1
        [$punch:4 $punch:4]8`,
    },
  ],
};

/** 試作した曲 */
export const BGM: Record<string, SongData> = {
  title,
  exploration,
  indoor,
  battle,
  dangerous,
  safehouse,
  night,
  despair,
  escape,
  gameover,
  ending,
  boss,
  boss_v1: bossV1,
  boss_v2: bossV2,
  battle_v1: battleV1,
  battle_v2: battleV2,
  battle_v3: battleV3,
  battle_v4: battleV4,
  battle_v5: battleV5,
  safehouse_v1: safehouseV1,
};

/** 新しい案（ディレクターの試聴待ち。ゲームではまだ鳴らない） */
export const BGM_CANDIDATES: readonly { id: string; use: string }[] = [];

/** 前の案（聴き比べ用。BGMの一覧には入れない） */
export const BGM_EARLIER: readonly string[] = ['battle_v1', 'battle_v2', 'battle_v3', 'battle_v4', 'battle_v5', 'boss_v1', 'boss_v2', 'safehouse_v1'];

/** 指示書のBGMの一覧（試聴画面に出す。まだない曲は「承認のあとに作る」） */
export const BGM_PLAN: readonly { id: string; use: string; mood: string }[] = [
  { id: 'title', use: 'タイトル画面', mood: '不吉、静かな恐怖' },
  { id: 'exploration', use: '市街地探索', mood: '孤独、不安、緊張' },
  { id: 'indoor', use: '建物内探索', mood: '閉塞感、不協和音' },
  { id: 'battle', use: '通常戦闘', mood: '無機質、切迫感' },
  { id: 'dangerous', use: '危険な状況', mood: '恐怖、混乱' },
  { id: 'safehouse', use: '安全な拠点', mood: 'わずかな安堵' },
  { id: 'night', use: '夜間探索', mood: '静寂、忍び寄る恐怖' },
  { id: 'despair', use: '絶望状態', mood: '不安定、精神的圧迫' },
  { id: 'escape', use: '脱出時（最後の脱出イベント）', mood: '緊張と希望' },
  { id: 'gameover', use: '死亡時', mood: '喪失、絶望' },
  { id: 'ending', use: 'クリア時', mood: '生還、余韻' },
  { id: 'boss', use: '主との戦い（ディレクター追加）', mood: '重圧、強大な敵' },
];
