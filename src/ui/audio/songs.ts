/**
 * BGM 9曲の楽譜（本作オリジナル）。書き方は synth.ts の冒頭を参照。
 * 1小節＝16ステップ（4分の4拍子・16分音符きざみ）。
 * ファミコンと同じく、1曲に矩形波2つ・三角波1つ・ノイズ1つまで。
 */
import type { Song } from './synth';

export type SongId =
  | 'title'
  | 'base'
  | 'baseNight'
  | 'explore'
  | 'combat'
  | 'boss'
  | 'crisis'
  | 'escape'
  | 'gameover';

/** 和音の4音（低い順）。伴奏の分散和音に使う */
const VOICING: Record<string, readonly [string, string, string, string]> = {
  Dm: ['d4', 'a4', 'd5', 'f5'],
  Bb: ['bb3', 'f4', 'bb4', 'd5'],
  'Bbmaj7#11': ['bb3', 'd4', 'e4', 'a4'],
  Bbm: ['bb3', 'f4', 'bb4', 'db5'],
  Gm: ['g3', 'd4', 'g4', 'bb4'],
  Gm7: ['g3', 'd4', 'f4', 'bb4'],
  A: ['a3', 'e4', 'a4', 'c#5'],
  F: ['f3', 'c4', 'f4', 'a4'],
  C: ['c4', 'g4', 'c5', 'e5'],
  Eb: ['eb4', 'g4', 'bb4', 'eb5'],
  Am: ['a3', 'e4', 'a4', 'c5'],
  'Am/G': ['g3', 'c4', 'e4', 'a4'],
  'G#dim7': ['g#3', 'b3', 'd4', 'f4'],
  'F#m7b5': ['f#3', 'a3', 'c4', 'e4'],
  'Fmaj7#11': ['f3', 'a3', 'b3', 'e4'],
  'E7b9': ['e3', 'g#3', 'd4', 'f4'],
  'Dm/C': ['c4', 'f4', 'a4', 'd5'],
  G: ['g3', 'd4', 'g4', 'b4'],
  E: ['e4', 'g#4', 'b4', 'e5'],
};

/** 和音の根音（ベースの音名） */
const ROOT: Record<string, string> = {
  Dm: 'd', Bb: 'bb', Bbm: 'bb', Gm: 'g', Gm7: 'g', A: 'a', F: 'f', C: 'c', Eb: 'eb', Am: 'a', G: 'g', E: 'e',
};

function voicing(chord: string): readonly [string, string, string, string] {
  const v = VOICING[chord];
  if (!v) throw new Error(`和音がない：${chord}`);
  return v;
}

function root(chord: string): string {
  const r = ROOT[chord];
  if (!r) throw new Error(`根音がない：${chord}`);
  return r;
}

/** 和音ごとに1小節の分散和音。pattern は和音の4音の番号、len は1音の長さ */
function arp(chords: string[], pattern: number[], len: number): string {
  return chords
    .map((c) => {
      const v = voicing(c);
      return pattern.map((i, n) => `${v[i] ?? v[0]}${n === 0 ? `:${len}` : ''}`).join(' ');
    })
    .join(' | ');
}

/** 和音ごとに1小節のベース。make は根音の音名から1小節ぶんの楽譜を作る */
function bass(chords: string[], make: (r: string) => string): string {
  return chords.map((c) => make(root(c))).join(' | ');
}

function rep(text: string, times: number): string {
  return Array.from({ length: times }, () => text).join(' | ');
}

/** 休み（小節数） */
function rest(bars: number): string {
  return `r:${bars * 16}`;
}

const LEAD_ENV = { attack: 0.01, decay: 0.5, sustain: 0.55, release: 0.1 };
const ARP_ENV = { attack: 0.003, decay: 0.18, sustain: 0.25, release: 0.06 };
const BASS_ENV = { attack: 0.003, decay: 0.05, sustain: 1, release: 0.02 };
const VIB = { depth: 0.15, rate: 5.5, delay: 0.25 };

// ─── タイトル「灰見の雨」：ゆっくり、さびしく（ニ短調） ───
const TITLE_CHORDS = ['Dm', 'Bb', 'Gm', 'A', 'Dm', 'Bb', 'Gm', 'A', 'F', 'C', 'Dm', 'Bb', 'Gm', 'Dm', 'Eb', 'A'];
const title: Song = {
  id: 'title',
  title: '灰見の雨',
  bpm: 72,
  loop: true,
  echo: { steps: 3, feedback: 0.35, mix: 0.35 },
  parts: [
    {
      wave: 'pulse25',
      volume: 0.17,
      env: LEAD_ENV,
      vibrato: VIB,
      notes: `
        a4:6 g4:2 f4:4 e4:4 | d4:12 r:4 | bb4:6 a4:2 g4:4 d5:4 | c#5:12 r:4
        a4:6 g4:2 f4:4 a4:4 | d5:6 c5:2 bb4:4 f4:4 | g4:4 bb4:4 a4:4 g4:4 | a4:16
        c5:6 a4:2 c5:4 f5:4 | e5:8 d5:4 c5:4 | d5:6 c5:2 a4:8 | bb4:6 a4:2 f4:8
        g4:6 a4:2 bb4:4 d5:4 | f5:8 e5:4 d5:4 | eb5:8 d5:4 bb4:4 | c#5:12 r:4`,
    },
    { wave: 'pulse12', volume: 0.1, env: ARP_ENV, notes: `v11 ${arp(TITLE_CHORDS, [0, 1, 2, 1, 3, 1, 2, 1], 2)}` },
    { wave: 'triangle', volume: 0.3, env: BASS_ENV, notes: bass(TITLE_CHORDS, (r) => `${r}2:8 ${r}2:6 ${r}3:2`) },
  ],
};

// ─── 拠点（昼）「仮の灯り」：休めるはずの場所なのに落ち着かない。半音ずつ下がるベースと心音（イ短調） ───
const BASE_CHORDS = ['Am', 'G#dim7', 'Am/G', 'F#m7b5', 'Fmaj7#11', 'E', 'E7b9', 'E', 'Dm', 'Dm/C', 'Bbmaj7#11', 'Am', 'Fmaj7#11', 'E', 'Am', 'E'];
const BASE_BASS = ['a2', 'g#2', 'g2', 'f#2', 'f2', 'e2', 'e2', 'e2', 'd2', 'c2', 'bb1', 'a1', 'f2', 'e2', 'a1', 'e2'];
const base: Song = {
  id: 'base',
  title: '仮の灯り',
  bpm: 80,
  loop: true,
  brightness: 5000,
  echo: { steps: 3, feedback: 0.35, mix: 0.3 },
  parts: [
    {
      wave: 'pulse25',
      volume: 0.14,
      env: LEAD_ENV,
      vibrato: { depth: 0.2, rate: 4.5, delay: 0.3 },
      notes: `
        e5:12 r:4 | f5:12 r:4 | e5:6 d5:2 c5:8 | c5:6 b4:2 a4:8
        b4:12 r:4 | g#4:8 a4:4 g#4:4 | f5:8 e5:8 | r:16
        a4:6 bb4:2 a4:8 | f5:8 e5:8 | e5:12 r:4 | c5:6 b4:2 a4:8
        a4:4 b4:4 c5:4 e5:4 | f5:8 e5:8 | c5:8 b4:4 a4:4 | g#4:12 r:4`,
    },
    { wave: 'pulse12', volume: 0.09, env: ARP_ENV, notes: `v9 ${arp(BASE_CHORDS, [0, 2, 1, 3, 0, 2, 1, 3], 2)}` },
    { wave: 'triangle', volume: 0.28, env: BASS_ENV, gate: 0.85, notes: BASE_BASS.map((r) => `${r}:8 ${r}:8`).join(' | ') },
    // 心音
    { wave: 'noise', volume: 0.14, notes: rep('v6 k:1 v3 k:7 v6 k:1 v3 k:7', 16) },
  ],
};

// ─── 拠点（夜）「雨の夜」：ゆっくり、まばらに。時計の音（ニ短調） ───
const NIGHT_CHORDS = ['Dm', 'Bb', 'Gm', 'A', 'Dm', 'F', 'Gm', 'A', 'Bb', 'F', 'Gm', 'Dm', 'Bb', 'Gm', 'A', 'A'];
const baseNight: Song = {
  id: 'baseNight',
  title: '雨の夜',
  bpm: 64,
  loop: true,
  echo: { steps: 3, feedback: 0.4, mix: 0.4 },
  parts: [
    {
      wave: 'pulse25',
      volume: 0.13,
      env: LEAD_ENV,
      vibrato: VIB,
      notes: `
        a4:4 f4:4 a4:4 d5:4 | d5:12 r:4 | r:16 | e4:4 a4:4 c#5:8
        a4:4 f4:4 a4:4 d5:4 | c5:8 a4:8 | bb4:8 g4:8 | a4:16
        r:16 | c5:6 a4:2 f4:8 | g4:4 bb4:4 d5:8 | a4:16
        r:8 bb4:4 d5:4 | d5:8 bb4:4 g4:4 | e4:8 c#5:8 | r:16`,
    },
    { wave: 'pulse12', volume: 0.08, env: { ...ARP_ENV, decay: 0.4 }, notes: `v9 ${arp(NIGHT_CHORDS, [0, 1, 2, 1], 4)}` },
    { wave: 'triangle', volume: 0.26, env: BASS_ENV, notes: bass(NIGHT_CHORDS, (r) => `${r}2:16`) },
    // 時計の音
    { wave: 'noise', volume: 0.1, notes: rep('v3 h:4 v1 h:4 v3 h:4 v1 h:4', 16) },
  ],
};

// ─── 探索（昼）「空っぽの街」：低く、不安が続く（ホ・フリギア） ───
const exploreBass = (b: string, lo: string): string => `${b}2:2 ${b}2 ${b}3 ${b}2 ${lo} ${b}2 ${b}3 ${b}2`;
const explore: Song = {
  id: 'explore',
  title: '空っぽの街',
  bpm: 100,
  loop: true,
  echo: { steps: 3, feedback: 0.3, mix: 0.3 },
  parts: [
    {
      wave: 'pulse25',
      volume: 0.15,
      env: LEAD_ENV,
      vibrato: VIB,
      notes: `
        ${rest(4)}
        e5:6 f5:2 e5:8 | r:8 d5:4 c5:4 | b4:6 c5:2 b4:4 a4:4 | b4:16
        f5:6 g5:2 f5:8 | r:8 e5:4 d5:4 | e5:4 g5:4 f5:4 e5:4 | b4:16
        c5:6 d5:2 e5:4 g5:4 | f5:8 e5:8 | f5:8 d#5:8 | e5:12 r:4`,
    },
    {
      wave: 'pulse12',
      volume: 0.09,
      env: { attack: 0.2, decay: 1, sustain: 0.6, release: 0.3 },
      notes: `v8 ${rep('b4:8 c5:8 | b4:16 | g4:8 a4:8 | f4:16', 3)} | c5:16 | b4:16 | a4:16 | b4:16`,
    },
    {
      wave: 'triangle',
      volume: 0.3,
      env: BASS_ENV,
      gate: 0.7,
      notes: [
        rep(exploreBass('e', 'f2'), 8),
        rep(exploreBass('f', 'gb2'), 2),
        rep(exploreBass('e', 'f2'), 2),
        rep(exploreBass('c', 'db2'), 2),
        rep(exploreBass('b', 'c2').replace(/b2/g, 'b1').replace(/b3/g, 'b2'), 2),
      ].join(' | '),
    },
    { wave: 'noise', volume: 0.1, notes: rep('v3 h:2 v1 h:2 v2 h:2 v1 h:2 v3 h:2 v1 h:2 v2 h:2 v1 h:2', 16) },
  ],
};

// ─── 戦闘「走ってくる」：低い音で、迫ってくる怖さとあせり（ホ・フリギア） ───
// ベース1小節：根音・その下・半音上（不安な音）
const combatBass = (r: string, lo: string, up: string): string => `${r}:2 ${r} ${r} ${lo} ${r} ${r} ${up} ${r}`;
// 半音でふるえる伴奏（1小節ぶん）
const tremolo = (a: string, b: string): string => rep(`${a}:1 ${b}`, 8).replace(/ \| /g, ' ');
const COMBAT_BEAT = 'v15 k:2 v6 h:1 h v12 s:2 v6 h:1 h v15 k:2 k v12 s v6 h:1 h';
const COMBAT_FILL = 'v15 k:2 v12 s:1 s v15 k:2 v12 s:1 s s s s s v13 s:2 v15 c:2';
const combat: Song = {
  id: 'combat',
  title: '走ってくる',
  bpm: 144,
  loop: true,
  brightness: 3500,
  parts: [
    {
      wave: 'pulse25',
      volume: 0.17,
      env: { attack: 0.005, decay: 0.3, sustain: 0.7, release: 0.05 },
      vibrato: { depth: 0.15, rate: 6, delay: 0.2 },
      notes: `
        e3:4 f3:4 e3:2 d3:2 e3:4 | g3:4 f3:4 e3:8 | e3:4 f3:4 g3:2 a3:2 bb3:4 | a3:8 g3:4 f3:4
        f3:4 gb3:4 f3:2 eb3:2 f3:4 | ab3:4 gb3:4 f3:8 | e3:2 e3 g3 e3 bb3:4 a3:4 | g3:4 f3:4 e3:4 d#3:4
        c4:4 e4:4 g4:4 f#4:4 | e4:12 r:4 | g4:4 f#4:4 e4:4 c4:4 | b3:12 r:4
        a3:4 c4:4 e4:4 f4:4 | f4:4 e4:4 d4:4 bb3:4 | b3:4 d#4:4 f#4:4 a4:4 | g4:4 f#4:4 d#4:4 b3:4`,
    },
    {
      wave: 'pulse12',
      volume: 0.06,
      env: { attack: 0.002, decay: 0.05, sustain: 0.5, release: 0.02 },
      notes: `v8 ${[
        rep(tremolo('e4', 'f4'), 4),
        rep(tremolo('f4', 'gb4'), 2),
        rep(tremolo('e4', 'f4'), 2),
        rep(tremolo('g4', 'ab4'), 4),
        tremolo('e4', 'f4'),
        tremolo('f4', 'gb4'),
        rep(tremolo('f#4', 'g4'), 2),
      ].join(' | ')}`,
    },
    {
      wave: 'triangle',
      volume: 0.34,
      env: BASS_ENV,
      gate: 0.75,
      notes: [
        rep(combatBass('e2', 'e1', 'f2'), 4),
        rep(combatBass('f2', 'f1', 'gb2'), 2),
        rep(combatBass('e2', 'e1', 'f2'), 2),
        rep(combatBass('c2', 'g1', 'db2'), 4),
        combatBass('a1', 'a1', 'bb1'),
        combatBass('bb1', 'bb1', 'b1'),
        rep(combatBass('b1', 'b1', 'c2'), 2),
      ].join(' | '),
    },
    { wave: 'noise', volume: 0.16, notes: `${rep(COMBAT_BEAT, 7)} | ${COMBAT_FILL} | ${rep(COMBAT_BEAT, 7)} | ${COMBAT_FILL}` },
  ],
};

// ─── 主との戦い「主」：重く、くり返しが多い（ハ短調・半音と増4度） ───
const bossBass = (r: string, up: string, down: string): string => `${r}:2 ${r} ${r.replace(/\d/, (d) => String(Number(d) + 1))} ${r} ${up} ${r} ${down} ${r}`;
const BOSS_BEAT = 'v15 k:4 v11 s v15 k:2 k v11 s:4';
const BOSS_FILL = 'v15 k:2 k v11 s v15 k v11 s:1 s s s v13 s s s s';
const boss: Song = {
  id: 'boss',
  title: '主',
  bpm: 126,
  loop: true,
  parts: [
    {
      wave: 'pulse50',
      volume: 0.13,
      env: { attack: 0.005, decay: 0.4, sustain: 0.65, release: 0.06 },
      vibrato: { depth: 0.2, rate: 5, delay: 0.3 },
      notes: `
        c5:4 eb5:4 d5:4 db5:4 | c5:12 r:4 | c5:4 eb5:4 f#5:4 f5:4 | eb5:8 d5:8
        g5:4 ab5:4 g5:4 f#5:4 | g5:12 r:4 | ab5:4 g5:4 eb5:4 d5:4 | c5:8 b4:8
        f#5:4 a5:4 g#5:4 g5:4 | f#5:12 r:4 | f#5:4 a5:4 c6:4 b5:4 | a5:8 g#5:8
        ab5:4 c6:4 b5:4 bb5:4 | ab5:8 g5:8 | g5:4 f5:4 eb5:4 d5:4 | b4:8 d5:8`,
    },
    {
      wave: 'pulse12',
      volume: 0.07,
      env: { attack: 0.002, decay: 0.05, sustain: 0.5, release: 0.02 },
      notes: `v9 ${rep(rep('c5:1 f#5', 8).replace(/ \| /g, ' '), 8)} | ${rep(rep('f#4:1 c5', 8).replace(/ \| /g, ' '), 4)} | ${rep(rep('ab4:1 d5', 8).replace(/ \| /g, ' '), 2)} | ${rep(rep('g4:1 db5', 8).replace(/ \| /g, ' '), 2)}`,
    },
    {
      wave: 'triangle',
      volume: 0.32,
      env: BASS_ENV,
      gate: 0.7,
      notes: [
        rep(bossBass('c2', 'db2', 'b1'), 8),
        rep(bossBass('f#2', 'g2', 'f2'), 4),
        rep(bossBass('ab1', 'a1', 'g1'), 2),
        bossBass('g1', 'ab1', 'gb1'),
        'g1:2 g2 g1 g2 g1 b1 d2 f2',
      ].join(' | '),
    },
    { wave: 'noise', volume: 0.17, notes: `${rep(BOSS_BEAT, 7)} | ${BOSS_FILL} | ${rep(BOSS_BEAT, 7)} | ${BOSS_FILL}` },
  ],
};

// ─── 最後の危機「北へ」：いちばん速く、追いつめられる（ニ短調） ───
const CRISIS_CHORDS = ['Dm', 'Dm', 'Bb', 'C', 'Dm', 'Dm', 'Bb', 'A', 'Gm', 'Gm', 'Dm', 'Dm', 'Eb', 'Eb', 'A', 'A'];
const CRISIS_BEAT = 'v15 k:2 v9 h:1 h v13 s:2 v9 h:1 h v15 k v9 h v15 k:2 v13 s v9 h:1 h';
const crisis: Song = {
  id: 'crisis',
  title: '北へ',
  bpm: 168,
  loop: true,
  parts: [
    {
      wave: 'pulse25',
      volume: 0.14,
      env: { attack: 0.005, decay: 0.3, sustain: 0.6, release: 0.05 },
      vibrato: { depth: 0.12, rate: 6.5, delay: 0.18 },
      notes: `
        d5:2 d5 f5 d5 a5:4 g5:2 f5 | e5:2 f5 d5:12 | d5:2 d5 f5 d5 bb5:4 a5:2 g5 | g5:2 a5 e5:12
        d5:2 d5 f5 d5 a5:4 g5:2 f5 | a5:4 d6 c6 a5 | bb5:4 a5 g5 f5 | e5:4 c#5 a4 e5
        g5:6 f5:2 d5:4 bb4 | g4:2 bb4 d5 g5 bb5:4 a5 | a5:6 g5:2 f5:4 d5 | d5:2 f5 a5 d6 c6:4 a5
        bb5:6 g5:2 eb5:4 g5 | bb5:4 c6 d6 eb6 | a5:8 g5:4 e5 | c#5:4 e5 a5 c#6`,
    },
    { wave: 'pulse12', volume: 0.07, env: ARP_ENV, notes: `v10 ${arp(CRISIS_CHORDS, [0, 1, 2, 3, 0, 1, 2, 3, 0, 1, 2, 3, 0, 1, 2, 3], 1)}` },
    { wave: 'triangle', volume: 0.3, env: BASS_ENV, gate: 0.75, notes: bass(CRISIS_CHORDS, (r) => rep(`${r}2:2 ${r}3:2`, 4).replace(/ \| /g, ' ')) },
    { wave: 'noise', volume: 0.15, notes: `${rep(CRISIS_BEAT, 15)} | v15 k:2 v13 s:1 s s:2 s:1 s v15 k:2 v13 s:1 s s s v15 c:2` },
  ],
};

// ─── 脱出・エンディング「灰見を出る」：盛り上がって、最後は静かに（ニ短調→ヘ長調） ───
const ESCAPE_CHORDS = ['Dm', 'Bb', 'F', 'C', 'Dm', 'Bb', 'Gm', 'A', 'Bb', 'C', 'F', 'Dm', 'Bb', 'C', 'F', 'F'];
const ESCAPE_END = ['Bb', 'Bbm', 'F', 'F'];
const ESCAPE_BEAT = 'v14 k:4 v8 h:2 h v12 s:4 v8 h:2 h';
const escape: Song = {
  id: 'escape',
  title: '灰見を出る',
  bpm: 112,
  loop: true,
  echo: { steps: 3, feedback: 0.25, mix: 0.25 },
  parts: [
    {
      wave: 'pulse25',
      volume: 0.15,
      env: LEAD_ENV,
      vibrato: VIB,
      notes: `
        a4:4 d5:4 e5:4 f5:4 | f5:6 e5:2 d5:8 | c5:4 f5:4 g5:4 a5:4 | g5:12 r:4
        a5:6 g5:2 f5:4 e5:4 | d5:6 c5:2 bb4:4 d5:4 | g5:6 f5:2 e5:4 d5:4 | c#5:8 e5:8
        f5:4 d5:4 bb5:4 a5:4 | g5:4 e5:4 c6:4 bb5:4 | a5:6 g5:2 f5:4 c5:4 | d5:6 e5:2 f5:4 a5:4
        bb5:8 a5:4 g5:4 | g5:4 a5:4 bb5:4 c6:4 | c6:12 a5:4 | f5:16
        v10 d5:8 f5:8 | db5:8 f5:8 | c5:8 a4:8 | f4:16`,
    },
    {
      wave: 'pulse12',
      volume: 0.09,
      env: ARP_ENV,
      notes: `v11 ${arp(ESCAPE_CHORDS, [0, 1, 2, 3, 2, 1, 2, 3], 2)} | v7 ${arp(ESCAPE_END, [0, 1, 2, 3], 4)}`,
    },
    {
      wave: 'triangle',
      volume: 0.3,
      env: BASS_ENV,
      gate: 0.8,
      notes: `${bass(ESCAPE_CHORDS, (r) => rep(`${r}2:2 ${r}3:2`, 4).replace(/ \| /g, ' '))} | ${bass(ESCAPE_END, (r) => `${r}2:16`)}`,
    },
    {
      wave: 'noise',
      volume: 0.13,
      notes: `${rep(ESCAPE_BEAT, 15)} | v12 s:2 s s:1 s s:2 s:1 s s s v15 k:2 c:2 | ${rest(4)}`,
    },
  ],
};

// ─── ゲームオーバー「ここで終わる」：1回だけ、下がって消える ───
const gameover: Song = {
  id: 'gameover',
  title: 'ここで終わる',
  bpm: 60,
  loop: false,
  echo: { steps: 3, feedback: 0.4, mix: 0.4 },
  parts: [
    {
      wave: 'pulse25',
      volume: 0.16,
      env: { attack: 0.01, decay: 0.8, sustain: 0.4, release: 0.3 },
      vibrato: { depth: 0.25, rate: 4.5, delay: 0.3 },
      notes: 'a4:4 g4:4 f4:4 e4:4 | d4:4 e4:4 c#4:8 | d4:16',
    },
    { wave: 'pulse12', volume: 0.09, env: { attack: 0.01, decay: 1.5, sustain: 0.3, release: 0.4 }, notes: 'v10 f4:8 c4:8 | bb3:8 a3:8 | r:16' },
    { wave: 'triangle', volume: 0.3, env: { ...BASS_ENV, release: 0.4 }, notes: 'd3:16 | g2:8 a2:8 | d2:16' },
    { wave: 'noise', volume: 0.12, notes: 'v6 c:16 | r:32' },
  ],
};

export const SONGS: Record<SongId, Song> = { title, base, baseNight, explore, combat, boss, crisis, escape, gameover };
