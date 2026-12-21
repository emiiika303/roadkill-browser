/**
 * 効果音（本作オリジナル）。1行＝1フレーム（1/60秒）で書く。
 * 実機のゲームと同じく、効果音はおもにパルス2・ノイズ・DPCMを使い、旋律（パルス1）と低音（三角波）は奪わない。
 * 優先度：高い効果音が鳴っているあいだ、低い効果音はそのチャンネルを奪えない。
 *
 * いまは「代表の10種」の試作だけ。残りは試聴と承認のあとに作る。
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

/** 試作した効果音 */
export const SFX: Record<string, SfxData> = { cursor, decide, cancel, itemGet, blunt, pistol, damage, scream, heartbeat, glass };

/** 指示書の効果音の一覧（試聴画面に出す。まだないものは「承認のあとに作る」） */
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
];
