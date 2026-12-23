/**
 * 効果音（本作オリジナル）。1行＝1フレーム（1/60秒）で書く。
 * 実機のゲームと同じく、効果音はおもにパルス2・ノイズ・DPCMを使い、旋律（パルス1）と低音（三角波）は奪わない。
 * 優先度：高い効果音が鳴っているあいだ、低い効果音はそのチャンネルを奪えない。
 *
 * 指示書の33種すべて（最初に代表の10種、そのあと残りの23種を作った）と、このゲームだけの11種。
 */
import type { SfxData } from '../driver';
import { hold, looped, ramp, stretch } from './macros';

const ONE = 1;

const cursor: SfxData = {
  id: 'cursor',
  title: 'カーソル移動',
  note: 'ごく短い、やわらかい音（50%）',
  speed: ONE,
  loop: false,
  priority: 1,
  instruments: { blip: { vol: hold(6, 5, 3, 1, 0), duty: hold(2) } },
  tracks: [{ ch: 'p2', inst: 'blip', notes: 'a5:5' }],
};

const decide: SfxData = {
  id: 'decide',
  title: '決定',
  note: '短く上がる2音（4度）',
  speed: ONE,
  loop: false,
  priority: 2,
  instruments: { ok: { vol: hold(9, 8, 7, 6, 5, 4, 3, 2, 1, 0), duty: hold(1) } },
  tracks: [{ ch: 'p2', inst: 'ok', notes: 'e5:3 a5:10' }],
};

const cancel: SfxData = {
  id: 'cancel',
  title: 'キャンセル',
  note: '短く下がる2音（4度）',
  speed: ONE,
  loop: false,
  priority: 2,
  instruments: { back: { vol: hold(8, 7, 6, 5, 4, 3, 2, 1, 0), duty: hold(2) } },
  tracks: [{ ch: 'p2', inst: 'back', notes: 'a4:3 e4:9' }],
};

const itemGet: SfxData = {
  id: 'itemGet',
  title: 'アイテム取得',
  note: '明るすぎない3音（4度と5度だけ。長調にも短調にも寄らない）',
  speed: ONE,
  loop: false,
  priority: 3,
  instruments: {
    chime: { vol: hold(11, 9, 8, 7, 6, 5, 5, 4, 4, 3, 3, 3, 2, 2, 2, 2, 1, 1, 1, 1, 1, 0), duty: hold(1, 1, 0) },
  },
  tracks: [{ ch: 'p2', inst: 'chime', notes: 'e5:4 a5:4 e6:22' }],
};

const blunt: SfxData = {
  id: 'blunt',
  title: '鈍器攻撃',
  note: '振りかぶる風切り（ノイズの高さが上がる）→ 重い打撃（ノイズの低音とDPCMの胴鳴り）',
  speed: ONE,
  loop: false,
  priority: 5,
  instruments: {
    swish: { vol: hold(2, 4, 6, 8, 7, 5), arp: hold(-4, -2, 0, 2, 3, 4) },
    impact: { vol: hold(15, 13, 11, 9, 8, 7, 6, 5, 4, 3, 3, 2, 2, 1, 1, 0), arp: hold(2, 1, 0, -1, -1, -2) },
    body: {},
  },
  tracks: [
    { ch: 'noise', inst: 'swish', notes: 'n9:6 @impact n4:20' },
    { ch: 'dpcm', inst: 'body', notes: 'r:6 $thud:20' },
  ],
};

const pistol: SfxData = {
  id: 'pistol',
  title: '拳銃',
  note: '明るい破裂から暗く沈むノイズ ＋ DPCMのざらついた芯',
  speed: ONE,
  loop: false,
  priority: 6,
  instruments: {
    shot: {
      vol: hold(15, 15, 14, 12, 10, 9, 8, 7, 6, 5, 4, 4, 3, 3, 2, 2, 2, 1, 1, 1, 0),
      arp: hold(3, 1, 0, -1, -2, -3, -4, -5, -6, -7, -8, -8, -9, -9, -10),
    },
    core: {},
  },
  tracks: [
    { ch: 'noise', inst: 'shot', notes: 'n13:26' },
    { ch: 'dpcm', inst: 'core', notes: '$blast:26' },
  ],
};

const damage: SfxData = {
  id: 'damage',
  title: '被ダメージ',
  note: 'パルス波のスイープ（実機の自動の音程下げ）で落ちる音 ＋ 短いノイズの衝撃',
  speed: ONE,
  loop: false,
  priority: 7,
  instruments: {
    hurt: { vol: hold(14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0), duty: hold(2, 3), sweep: { period: 1, shift: 3, up: false } },
    crunch: { vol: hold(11, 9, 7, 5, 3, 1, 0), arp: hold(0, -2, -3) },
  },
  tracks: [
    { ch: 'p2', inst: 'hurt', notes: 'a4:18' },
    { ch: 'noise', inst: 'crunch', notes: 'n7:8 r:10' },
  ],
};

const scream: SfxData = {
  id: 'scream',
  title: '感染者の叫び',
  note: 'DPCMの声（コードで作った「アー」）＋ ゆれながら上ずるパルス波 ＋ 短い周期のノイズのかすれ',
  speed: ONE,
  loop: false,
  priority: 8,
  instruments: {
    wail: { vol: hold(...ramp(2, 7, 10), ...stretch([7], 20), ...ramp(7, 0, 20)), duty: hold(0) },
    rasp: { vol: hold(...ramp(1, 5, 8), ...stretch([5], 24), ...ramp(5, 0, 16)), duty: hold(1), arp: looped([0, 1, 0, -1], 0) },
    voice: {},
  },
  tracks: [
    { ch: 'p2', inst: 'wail', notes: '~70,11 f4:6 p25 c5:18 p8 a4:24' },
    { ch: 'noise', inst: 'rasp', notes: 'n8:48' },
    { ch: 'dpcm', inst: 'voice', notes: '$scream:48' },
  ],
};

const heartbeat: SfxData = {
  id: 'heartbeat',
  title: '心臓の鼓動',
  note: 'DPCMの低い2つの音（ドクン）。体力が少ないときにくり返す。BGMの旋律と低音を奪わない',
  speed: ONE,
  loop: false,
  priority: 1,
  instruments: { beat: {} },
  tracks: [{ ch: 'dpcm', inst: 'beat', notes: '$heart:26' }],
};

const glass: SfxData = {
  id: 'glass',
  title: 'ガラス破損',
  note: '短い周期のノイズ（金属的なきらめき）が跳ねる ＋ パルス波の細かい破片',
  speed: ONE,
  loop: false,
  priority: 5,
  instruments: {
    shatter: {
      vol: hold(15, 12, 10, 9, 8, 7, 6, 5, 5, 4, 4, 3, 3, 2, 2, 2, 1, 1, 1, 0),
      arp: looped([0, 2, -1, 3, 1, -2, 2, 0, -3, 1], 0),
      duty: hold(0, 0, 1),
    },
    tink: { vol: hold(7, 5, 3, 2, 1, 0), duty: hold(0) },
  },
  tracks: [
    { ch: 'noise', inst: 'shatter', notes: 'n13:30' },
    { ch: 'p2', inst: 'tink', notes: 'r:2 c7:3 g6:3 e7:3 b6:3 f6:4 c7:4 a6:8' },
  ],
};

// ─────────────────────────────────────────────
// ここから残りの23種（指示書の効果音の一覧の残り。どれも本作オリジナル）
// ─────────────────────────────────────────────
const fade = (from: number, frames: number): number[] => ramp(from, 0, frames);

// ── UI ──
const menuOpen: SfxData = {
  id: 'menuOpen',
  title: 'メニュー表示',
  note: '短く上がる3音（細い12.5%の音。決定より小さく軽い）',
  speed: ONE,
  loop: false,
  priority: 2,
  instruments: { open: { vol: hold(7, 6, 5, 4, 3, 2, 1, 0), duty: hold(0) } },
  tracks: [{ ch: 'p2', inst: 'open', notes: 'a4:2 d5:2 a5:8' }],
};

const denied: SfxData = {
  id: 'denied',
  title: '選択不可',
  note: '低い「ブッブッ」（同じ低い音を2回。決まらないことが分かる）',
  speed: ONE,
  loop: false,
  priority: 2,
  instruments: { buzz: { vol: hold(9, 9, 8, 7, 0), duty: hold(2) } },
  tracks: [{ ch: 'p2', inst: 'buzz', notes: 'c#3:5 r:3 c#3:8' }],
};

const itemUse: SfxData = {
  id: 'itemUse',
  title: 'アイテム使用',
  note: '息のようなノイズと、すべって上がるやわらかい音（包帯を巻く・薬を飲む）',
  speed: ONE,
  loop: false,
  priority: 3,
  instruments: {
    rise: { vol: hold(...ramp(2, 8, 6), ...fade(8, 14)), duty: hold(2) },
    breath: { vol: hold(...ramp(1, 4, 6), ...fade(4, 10)) },
  },
  tracks: [
    { ch: 'p2', inst: 'rise', notes: 'p30 e4:2 a4:18' },
    { ch: 'noise', inst: 'breath', notes: 'n11:16 r:4' },
  ],
};

// ── 戦闘 ──
const punch: SfxData = {
  id: 'punch',
  title: '素手攻撃',
  note: '短い風切りと、こもった打撃（DPCMの短い太鼓）',
  speed: ONE,
  loop: false,
  priority: 5,
  instruments: {
    swish: { vol: hold(2, 4, 5, 3), arp: hold(-2, 0, 2, 3) },
    thump: { vol: hold(12, 10, 8, 6, 4, 3, 2, 1, 0), arp: hold(0, -1, -2) },
    body: {},
  },
  tracks: [
    { ch: 'noise', inst: 'swish', notes: 'n9:4 @thump n6:10' },
    { ch: 'dpcm', inst: 'body', notes: 'r:4 $punch:10' },
  ],
};

const blade: SfxData = {
  id: 'blade',
  title: '刃物攻撃',
  note: '鋭く上がる風切り → 短い周期のノイズの金属的な「シャッ」＋ 細い刃の鳴り',
  speed: ONE,
  loop: false,
  priority: 5,
  instruments: {
    swish: { vol: hold(6, 10, 13, 15), arp: hold(-5, -3, -1, 1) },
    slice: { vol: hold(15, 15, 14, 12, 10, 8, 7, 6, 5, 4, 3, 2, 1, 0), duty: hold(1), arp: hold(0, 1, 2, 1, 0, -1) },
    edge: { vol: hold(10, 9, 7, 6, 5, 4, 3, 2, 2, 1, 1, 0), duty: hold(0) },
  },
  tracks: [
    { ch: 'noise', inst: 'swish', notes: 'n8:4 @slice n10:14' },
    { ch: 'p2', inst: 'edge', notes: 'r:4 a5:3 e5:11' },
  ],
};

const shotgun: SfxData = {
  id: 'shotgun',
  title: '散弾銃',
  note: '拳銃より長く低い爆発（ノイズが長く沈む）＋ DPCMの破裂 ＋ 最後に弾をこめる「カシャッ」',
  speed: ONE,
  loop: false,
  priority: 6,
  instruments: {
    boom: {
      vol: hold(15, 15, 15, 14, 13, 12, 11, 10, 9, 8, 8, 7, 7, 6, 6, 5, 5, 4, 4, 3, 3, 3, 2, 2, 2, 1, 1, 1, 0),
      arp: hold(2, 0, -1, -2, -3, -4, -5, -6, -7, -8, -8, -9, -9, -10, -10, -11),
    },
    click: { vol: hold(8, 5, 2, 0), duty: hold(1) },
    core: {},
  },
  tracks: [
    { ch: 'noise', inst: 'boom', notes: 'n12:36 r:6 @click n14:5 r:4 n12:6' },
    { ch: 'dpcm', inst: 'core', notes: '$blast:20 $thud:37' },
  ],
};

const hit: SfxData = {
  id: 'hit',
  title: '攻撃命中',
  note: '乾いた打撃のノイズ ＋ 一瞬で落ちる低い音（当たった手ごたえ）',
  speed: ONE,
  loop: false,
  priority: 5,
  instruments: {
    crack: { vol: hold(14, 11, 8, 6, 4, 3, 2, 1, 0), arp: hold(1, 0, -1, -2) },
    drop: { vol: hold(10, 8, 6, 4, 2, 0), duty: hold(1), sweep: { period: 0, shift: 2, up: false } },
  },
  tracks: [
    { ch: 'noise', inst: 'crack', notes: 'n8:10' },
    { ch: 'p2', inst: 'drop', notes: 'a3:8 r:2' },
  ],
};

const miss: SfxData = {
  id: 'miss',
  title: '攻撃失敗',
  note: '空を切る、やわらかい風切りだけ（上がってすぐ下がる）',
  speed: ONE,
  loop: false,
  priority: 4,
  instruments: { whoosh: { vol: hold(3, 6, 9, 11, 11, 10, 8, 6, 4, 3, 2, 1, 0), arp: hold(-5, -3, -1, 0, 0, -1, -2, -3, -4, -5) } },
  tracks: [{ ch: 'noise', inst: 'whoosh', notes: 'n10:16' }],
};

const critical: SfxData = {
  id: 'critical',
  title: 'クリティカル',
  note: '命中より重い打撃（ノイズとDPCMの胴鳴り）＋ 短く鋭い5度の「キン」',
  speed: ONE,
  loop: false,
  priority: 7,
  instruments: {
    smash: { vol: hold(15, 14, 12, 10, 9, 8, 7, 6, 5, 4, 3, 2, 2, 1, 1, 0), arp: hold(2, 0, -2, -3, -4, -5) },
    ring: { vol: hold(11, 10, 9, 8, 7, 6, 5, 4, 3, 3, 2, 2, 1, 1, 0), duty: hold(0) },
    body: {},
  },
  tracks: [
    { ch: 'noise', inst: 'smash', notes: 'n6:20' },
    { ch: 'p2', inst: 'ring', notes: 'e5:2 b5:2 e5:2 b5:14' },
    { ch: 'dpcm', inst: 'body', notes: '$thud:20' },
  ],
};

const dodge: SfxData = {
  id: 'dodge',
  title: '回避',
  note: 'パルス波のスイープですばやく上がる音 ＋ 小さな衣ずれ',
  speed: ONE,
  loop: false,
  priority: 4,
  instruments: {
    zip: { vol: hold(8, 8, 7, 6, 5, 4, 3, 2, 1, 0), duty: hold(2), sweep: { period: 0, shift: 3, up: true } },
    rustle: { vol: hold(2, 3, 2, 1, 0) },
  },
  tracks: [
    { ch: 'p2', inst: 'zip', notes: 'e3:12' },
    { ch: 'noise', inst: 'rustle', notes: 'n12:8 r:4' },
  ],
};

const appear: SfxData = {
  id: 'appear',
  title: '感染者出現',
  note: '短い恐怖の演出（指示書7章）：三全音でぶつかる、ふるえる刺すような音 ＋ ノイズの息 ＋ DPCMの重い音',
  speed: ONE,
  loop: false,
  priority: 7,
  instruments: {
    sting: { vol: hold(13, 13, 12, 12, 11, 10, 9, 9, 8, ...ramp(8, 0, 30)), duty: hold(0, 0, 1) },
    gasp: { vol: hold(...ramp(6, 2, 10), ...fade(2, 20)), arp: hold(...ramp(0, -4, 30)) },
    body: {},
  },
  tracks: [
    { ch: 'p2', inst: 'sting', notes: '~60,9 e5:3 bb4:37' },
    { ch: 'noise', inst: 'gasp', notes: 'n9:30 r:10' },
    { ch: 'dpcm', inst: 'body', notes: '$thud:40' },
  ],
};

const kill: SfxData = {
  id: 'kill',
  title: '敵撃破',
  note: '落ちていく音（パルス波のスイープ）と、倒れる重い音（ノイズとDPCM）',
  speed: ONE,
  loop: false,
  priority: 5,
  instruments: {
    fall: { vol: hold(11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0), duty: hold(2), sweep: { period: 2, shift: 3, up: false } },
    collapse: { vol: hold(10, 9, 8, 7, 6, 5, 4, 3, 2, 2, 1, 1, 0), arp: hold(0, -1, -2, -3, -4) },
    body: {},
  },
  tracks: [
    { ch: 'p2', inst: 'fall', notes: 'd4:16 r:8' },
    { ch: 'noise', inst: 'collapse', notes: 'r:8 n4:16' },
    { ch: 'dpcm', inst: 'body', notes: 'r:8 $thud:16' },
  ],
};

const lastFall: SfxData = {
  id: 'lastFall',
  title: 'とどめ（最後の敵が倒れる）',
  note: '一撃のあと、ゆっくり下がる音と、膝・体の順に落ちる重い音。曲が止まったなかに響く',
  speed: ONE,
  loop: false,
  priority: 6,
  instruments: {
    drop: { vol: hold(12, 11, 11, 10, 10, 9, 8, 8, 7, 6, 6, 5, 4, 4, 3, 3, 2, 2, 1, 1, 0), duty: hold(2), sweep: { period: 4, shift: 4, up: false } },
    dust: { vol: hold(12, 10, 8, 7, 6, 5, 4, 4, 3, 3, 2, 2, 2, 1, 1, 1, 0), arp: hold(0, -1, -2, -3, -4, -5) },
    body: {},
  },
  tracks: [
    { ch: 'p2', inst: 'drop', notes: 'r:6 a3:24 r:34' },
    { ch: 'noise', inst: 'dust', notes: 'n8:6 r:18 n5:18 n3:22' },
    { ch: 'dpcm', inst: 'body', notes: '$punch:6 r:18 $thud:18 $thud:22' },
  ],
};

const battleEnd: SfxData = {
  id: 'battleEnd',
  title: '戦闘終了',
  note: '静かに下がって落ち着く3音（勝ったよろこびではなく、息をつく感じ）',
  speed: ONE,
  loop: false,
  priority: 3,
  instruments: { breath: { vol: hold(9, 8, 7, 7, 6, 6, 5, 5, ...ramp(5, 0, 30)), duty: hold(2) } },
  tracks: [{ ch: 'p2', inst: 'breath', notes: '~10,5 e5:7 b4:7 a4:40' }],
};

// ── 探索・イベント ──
const door: SfxData = {
  id: 'door',
  title: 'ドア開閉',
  note: '低いノイズのきしみ（高さがゆっくり動く）→ 閉まる重い音',
  speed: ONE,
  loop: false,
  priority: 3,
  instruments: {
    creak: { vol: hold(...ramp(1, 5, 8), ...stretch([5], 10), ...fade(5, 8)), arp: hold(...ramp(0, 3, 14), ...ramp(3, 1, 12)) },
    shut: { vol: hold(11, 9, 7, 5, 3, 2, 1, 0) },
    body: {},
  },
  tracks: [
    { ch: 'noise', inst: 'creak', notes: 'n2:26 @shut n5:12' },
    { ch: 'dpcm', inst: 'body', notes: 'r:26 $thud:12' },
  ],
};

const locked: SfxData = {
  id: 'locked',
  title: '施錠されたドア',
  note: '取っ手が引っかかる金属のガチャガチャ（短い周期のノイズを4回）',
  speed: ONE,
  loop: false,
  priority: 3,
  instruments: { rattle: { vol: hold(15, 11, 7, 3, 0), duty: hold(1) } },
  tracks: [{ ch: 'noise', inst: 'rattle', notes: 'n11:4 r:2 n12:4 r:4 n11:4 r:2 n12:8' }],
};

const unlock: SfxData = {
  id: 'unlock',
  title: '鍵の解除',
  note: '金属の「カチッ」→ 少し低い「カチャン」（鍵が回る）',
  speed: ONE,
  loop: false,
  priority: 3,
  instruments: {
    click: { vol: hold(11, 7, 3, 0), duty: hold(1) },
    clack: { vol: hold(12, 9, 6, 4, 2, 1, 0), duty: hold(1) },
    tick: { vol: hold(5, 3, 1, 0), duty: hold(0) },
  },
  tracks: [
    { ch: 'noise', inst: 'click', notes: 'n14:6 r:6 @clack n11:10' },
    { ch: 'p2', inst: 'tick', notes: 'r:12 c5:4 r:6' },
  ],
};

const step: SfxData = {
  id: 'step',
  title: '足音',
  note: '低く短いノイズ1つ（くり返して足音にする）',
  speed: ONE,
  loop: false,
  priority: 1,
  instruments: { foot: { vol: hold(13, 10, 7, 4, 2, 0), arp: hold(0, -1, -1) } },
  tracks: [{ ch: 'noise', inst: 'foot', notes: 'n4:8' }],
};

const found: SfxData = {
  id: 'found',
  title: '物資発見',
  note: '小さくきらめく音（5度とオクターブの速い分散和音が消えていく）。アイテム取得より控えめ',
  speed: ONE,
  loop: false,
  priority: 3,
  instruments: { glint: { vol: hold(8, 8, 7, 7, 6, 6, 5, 5, 4, 4, 3, 3, 3, 2, 2, 2, 1, 1, 1, 0), arp: looped([0, 7, 12], 0), duty: hold(0) } },
  tracks: [{ ch: 'p2', inst: 'glint', notes: 'd5:24' }],
};

const warning: SfxData = {
  id: 'warning',
  title: '危険警告',
  note: '低い三全音の2音を2回（サイレンのよう。BGMの危険な曲と同じ音程）',
  speed: ONE,
  loop: false,
  priority: 6,
  instruments: { alarm: { vol: hold(11, 11, 10, 10, 9, 8, 0), duty: hold(1) } },
  tracks: [{ ch: 'p2', inst: 'alarm', notes: 'e4:7 bb3:7 e4:7 bb3:10' }],
};

const infection: SfxData = {
  id: 'infection',
  title: '感染進行',
  note: '大きくゆがんで沈む音（ビブラートとすべり）＋ 低いノイズのうなり ＋ DPCMの鼓動',
  speed: ONE,
  loop: false,
  priority: 6,
  instruments: {
    warp: { vol: hold(...ramp(4, 11, 8), ...stretch([11], 16), ...fade(11, 24)), duty: hold(3) },
    rumble: { vol: hold(...ramp(1, 6, 10), ...fade(6, 34)) },
    pulse: {},
  },
  tracks: [
    { ch: 'p2', inst: 'warp', notes: '~90,6 c4:6 p5 g3:42' },
    { ch: 'noise', inst: 'rumble', notes: 'n2:44 r:4' },
    { ch: 'dpcm', inst: 'pulse', notes: '$heart:48' },
  ],
};

const despairUp: SfxData = {
  id: 'despairUp',
  title: '絶望値上昇',
  note: '半音ずり落ちる、ため息のような低い音 ＋ かすかな風（ゆっくり大きくなって消える）',
  speed: ONE,
  loop: false,
  priority: 4,
  instruments: {
    sigh: { vol: hold(...ramp(3, 10, 10), ...stretch([10], 12), ...fade(10, 26)), duty: hold(0) },
    wind: { vol: hold(...ramp(0, 3, 16), ...fade(3, 32)) },
  },
  tracks: [
    { ch: 'p2', inst: 'sigh', notes: '~25,4 e4:12 p3 eb4:36' },
    { ch: 'noise', inst: 'wind', notes: 'n3:48' },
  ],
};

const questDone: SfxData = {
  id: 'questDone',
  title: 'クエスト達成',
  note: '短調の分散和音で上がる4音（やりとげたが、明るくはしない）',
  speed: ONE,
  loop: false,
  priority: 4,
  instruments: { done: { vol: hold(10, 9, 8, 8, 7, 7, 6, 6, 5, 5, ...ramp(5, 0, 30)), duty: hold(2, 2, 1) } },
  tracks: [{ ch: 'p2', inst: 'done', notes: 'a4:5 c5:5 e5:5 a5:40' }],
};

const death: SfxData = {
  id: 'death',
  title: 'プレイヤー死亡',
  note: 'ゆっくり落ちていく長い音（パルス波のスイープ）＋ 重い倒れる音 ＋ 長く消えるノイズ。BGMを止めたあとに鳴らす想定',
  speed: ONE,
  loop: false,
  priority: 9,
  instruments: {
    fall: { vol: hold(...stretch([12], 16), ...ramp(12, 0, 48)), duty: hold(2, 2, 2, 3), sweep: { period: 4, shift: 4, up: false } },
    dust: { vol: hold(12, 10, 9, 8, 7, 6, ...ramp(6, 0, 48)), arp: hold(...ramp(0, -5, 40)) },
    body: {},
  },
  tracks: [
    { ch: 'p2', inst: 'fall', notes: '~20,4 a4:64' },
    { ch: 'noise', inst: 'dust', notes: 'r:8 n4:56' },
    { ch: 'dpcm', inst: 'body', notes: 'r:8 $thud:56' },
  ],
};

// ─────────────────────────────────────────────
// このゲームだけの音（指示書の33種にない。ゲームに入れる案でディレクター承認）
// ─────────────────────────────────────────────
const molotov: SfxData = {
  id: 'molotov',
  title: '火炎瓶',
  note: '瓶が割れる金属的なノイズ → 低く燃え広がる「ゴォッ」（ノイズがふくらんで沈む）',
  speed: ONE,
  loop: false,
  priority: 6,
  instruments: {
    smash: { vol: hold(14, 11, 9, 7, 5, 3, 2, 1, 0), duty: hold(1), arp: looped([0, 2, -1, 3], 0) },
    roar: { vol: hold(...ramp(4, 12, 10), ...stretch([12], 8), ...fade(12, 34)), arp: hold(...ramp(2, -3, 50)) },
    body: {},
  },
  tracks: [
    { ch: 'noise', inst: 'smash', notes: 'n13:9 @roar n6:52' },
    { ch: 'dpcm', inst: 'body', notes: 'r:9 $thud:52' },
  ],
};

const levelUp: SfxData = {
  id: 'levelUp',
  title: 'レベルアップ',
  note: '4度と5度で上がる4音（強くなったが、はしゃがない）',
  speed: ONE,
  loop: false,
  priority: 4,
  instruments: { up: { vol: hold(10, 9, 9, 8, 8, 7, 7, 6, ...ramp(6, 0, 30)), duty: hold(2, 2, 1) } },
  tracks: [{ ch: 'p2', inst: 'up', notes: 'a4:4 d5:4 e5:4 a5:34' }],
};

const recruit: SfxData = {
  id: 'recruit',
  title: '仲間が加わる',
  note: 'やわらかい長調の3音（この作品でいちばん温かい音。それでも小さく）',
  speed: ONE,
  loop: false,
  priority: 4,
  instruments: { warm: { vol: hold(...ramp(4, 9, 4), 9, 9, 8, 8, 7, ...ramp(7, 0, 40)), duty: hold(2) } },
  tracks: [{ ch: 'p2', inst: 'warm', notes: '~8,5 e4:7 a4:7 c#5:40' }],
};

const companionLost: SfxData = {
  id: 'companionLost',
  title: '仲間が去る・亡くなる',
  note: 'ゆっくり下がる短調の3音と、遠い重い音',
  speed: ONE,
  loop: false,
  priority: 5,
  instruments: {
    loss: { vol: hold(...ramp(3, 10, 6), ...stretch([10], 8), ...ramp(10, 0, 44)), duty: hold(2) },
    body: {},
  },
  tracks: [
    { ch: 'p2', inst: 'loss', notes: '~14,4 c5:10 b4:10 g4:40' },
    { ch: 'dpcm', inst: 'body', notes: 'r:6 $far:54' },
  ],
};

// ── 場面のページ（物語・ホラー演出の見本） ──
const knock: SfxData = {
  id: 'knock',
  title: '戸を叩く音',
  note: '乾いた短い音を、同じ間で3回（低いパルス波 ＋ こもったノイズ）。返事を待つように、最後に間があく',
  speed: ONE,
  loop: false,
  priority: 4,
  instruments: { wood: { vol: hold(11, 7, 4, 2, 0), duty: hold(2), arp: hold(0, -3, -5) }, rap: { vol: hold(12, 7, 3, 1, 0), arp: hold(0, -1) } },
  tracks: [
    { ch: 'p2', inst: 'wood', notes: 'g3:6 r:17 g3:6 r:17 g3:6 r:8' },
    { ch: 'noise', inst: 'rap', notes: 'n6:6 r:17 n6:6 r:17 n6:6 r:8' },
  ],
};

const chime: SfxData = {
  id: 'chime',
  title: '院内放送のチャイム',
  note: '「ポーン」と1音だけ。きれいな音が、最後にわずかに下がって濁る',
  speed: ONE,
  loop: false,
  priority: 4,
  instruments: { tone: { vol: hold(...ramp(5, 10, 3), ...stretch([9, 8], 8), ...ramp(8, 0, 48)), duty: hold(2) } },
  tracks: [{ ch: 'p2', inst: 'tone', notes: '~6,3 e5:50 d#5:18' }],
};

const doorbell: SfxData = {
  id: 'doorbell',
  title: '呼び鈴',
  note: '「ピン・ポーン」の2音（長3度下がる）',
  speed: ONE,
  loop: false,
  priority: 4,
  instruments: { bell: { vol: hold(11, 10, 9, 9, 8, 8, 7, 7, 6, ...ramp(6, 0, 44)), duty: hold(2) } },
  tracks: [{ ch: 'p2', inst: 'bell', notes: 'g#5:22 e5:46' }],
};

const schoolbell: SfxData = {
  id: 'schoolbell',
  title: '学校のチャイム',
  note: '「キン・コン・カン・コン」の4音。機械が古く、少しずつ間のびする',
  speed: ONE,
  loop: false,
  priority: 4,
  instruments: { bell: { vol: hold(10, 9, 9, 8, 7, 7, 6, ...ramp(6, 0, 30)), duty: hold(2) } },
  tracks: [{ ch: 'p2', inst: 'bell', notes: '~10,3 a4:14 f4:15 g4:16 c4:23' }],
};

const firebell: SfxData = {
  id: 'firebell',
  title: '半鐘',
  note: '火の見櫓の鐘を続けて3回たたく、かたい金属の音',
  speed: ONE,
  loop: false,
  priority: 5,
  instruments: {
    ring: { vol: hold(12, 10, 8, 7, 6, 5, 5, 4, 4, 3, 3, 2, 2, 1, 1, 0), duty: hold(0, 1), arp: looped([0, 7], 0) },
    hit: { vol: hold(9, 4, 1, 0), arp: hold(2, 0) },
  },
  tracks: [
    { ch: 'p2', inst: 'ring', notes: 'a#4:21 a#4:21 a#4:26' },
    { ch: 'noise', inst: 'hit', notes: 'n12:21 n12:21 n12:26' },
  ],
};

const jump: SfxData = {
  id: 'jump',
  title: '驚かせる音',
  note: '静けさのあとの一撃：半音でぶつかる高いパルス波が急に落ちる ＋ ノイズの破裂 ＋ DPCMの重い音',
  speed: ONE,
  loop: false,
  priority: 9,
  instruments: {
    stab: { vol: hold(...stretch([14], 14), ...ramp(14, 0, 40)), duty: hold(0, 1), arp: looped([0, 1, 6, 1], 0) },
    burst: { vol: hold(15, 14, 12, 11, 10, 9, 8, ...ramp(8, 0, 32)), arp: hold(...ramp(2, -5, 30)) },
    body: {},
  },
  tracks: [
    { ch: 'p2', inst: 'stab', notes: 'b5:14 p6 b3:42' },
    { ch: 'noise', inst: 'burst', notes: 'n11:44 r:12' },
    { ch: 'dpcm', inst: 'body', notes: '$thud:56' },
  ],
};

/** 効果音（指示書の33種と、このゲームだけの5種） */
export const SFX: Record<string, SfxData> = {
  cursor,
  decide,
  cancel,
  menuOpen,
  denied,
  itemGet,
  itemUse,
  punch,
  blade,
  blunt,
  pistol,
  shotgun,
  hit,
  miss,
  critical,
  damage,
  dodge,
  appear,
  scream,
  kill,
  lastFall,
  battleEnd,
  door,
  locked,
  unlock,
  step,
  glass,
  found,
  warning,
  heartbeat,
  infection,
  despairUp,
  questDone,
  death,
  molotov,
  levelUp,
  recruit,
  companionLost,
  knock,
  jump,
  chime,
  doorbell,
  schoolbell,
  firebell,
};

/** 効果音の一覧（試聴画面に出す）。指示書の33種と、このゲームだけの11種 */
export const SFX_PLAN: readonly { group: string; items: readonly { id: string; name: string }[] }[] = [
  {
    group: 'UI',
    items: [
      { id: 'cursor', name: 'カーソル移動' },
      { id: 'decide', name: '決定' },
      { id: 'cancel', name: 'キャンセル' },
      { id: 'menuOpen', name: 'メニュー表示' },
      { id: 'denied', name: '選択不可' },
      { id: 'itemGet', name: 'アイテム取得' },
      { id: 'itemUse', name: 'アイテム使用' },
    ],
  },
  {
    group: '戦闘',
    items: [
      { id: 'punch', name: '素手攻撃' },
      { id: 'blade', name: '刃物攻撃' },
      { id: 'blunt', name: '鈍器攻撃' },
      { id: 'pistol', name: '拳銃' },
      { id: 'shotgun', name: '散弾銃' },
      { id: 'hit', name: '攻撃命中' },
      { id: 'miss', name: '攻撃失敗' },
      { id: 'critical', name: 'クリティカル' },
      { id: 'damage', name: '被ダメージ' },
      { id: 'dodge', name: '回避' },
      { id: 'appear', name: '感染者出現' },
      { id: 'scream', name: '感染者の叫び' },
      { id: 'kill', name: '敵撃破' },
      { id: 'battleEnd', name: '戦闘終了' },
    ],
  },
  {
    group: '探索・イベント',
    items: [
      { id: 'door', name: 'ドア開閉' },
      { id: 'locked', name: '施錠されたドア' },
      { id: 'unlock', name: '鍵の解除' },
      { id: 'step', name: '足音' },
      { id: 'glass', name: 'ガラス破損' },
      { id: 'found', name: '物資発見' },
      { id: 'warning', name: '危険警告' },
      { id: 'heartbeat', name: '心臓の鼓動' },
      { id: 'infection', name: '感染進行' },
      { id: 'despairUp', name: '絶望値上昇' },
      { id: 'questDone', name: 'クエスト達成' },
      { id: 'death', name: 'プレイヤー死亡' },
    ],
  },
  {
    group: 'このゲームだけの音',
    items: [
      { id: 'lastFall', name: 'とどめ（最後の敵が倒れる）' },
      { id: 'molotov', name: '火炎瓶' },
      { id: 'levelUp', name: 'レベルアップ' },
      { id: 'recruit', name: '仲間が加わる' },
      { id: 'companionLost', name: '仲間が去る・亡くなる' },
    ],
  },
  {
    group: '物語の場面',
    items: [
      { id: 'knock', name: '戸を叩く音' },
      { id: 'jump', name: '驚かせる音' },
      { id: 'chime', name: '院内放送のチャイム' },
      { id: 'doorbell', name: '呼び鈴' },
      { id: 'schoolbell', name: '学校のチャイム' },
      { id: 'firebell', name: '半鐘' },
    ],
  },
];
