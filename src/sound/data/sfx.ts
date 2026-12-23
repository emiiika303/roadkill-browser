/**
 * ゲームの効果音（本作オリジナル）。ディレクターの指示（2026-12-22）で、ホラーゲームにふさわしい暗い音色だけで作り直した。
 * 指示書の33種と、このゲームだけの13種。前の効果音は sfx-v1.ts（聴き比べ用）。
 *
 * 決めごと（テストでも確かめる）：
 *   ・パルス波はミの4（約330Hz）より上を使わない。高い「ピッ」「キラッ」をなくす
 *   ・短い周期のノイズ（金属的な高い音）を使わない。ノイズの高さは9まで
 *   ・上がる長調の音階を使わない。知らせの音も、低い鐘・鉄・息・鼓動で表す
 *   ・土台は、肉・骨・木のきしみ・息・うめきなどの低い録音（dpcm.ts。コードで作る）
 *
 * 例外（ディレクターの指示、2026-12-23）：戦闘の10種（SHARP）は、もう少し高めでキレのよい音にする。
 *   頭の1〜2コマだけ高い音を置き、すぐ低く落として切る。金属的な短い周期のノイズと、「ピッ」に聞こえる音は使わない。
 *   前の暗い音は sfx-v2.ts（聴き比べ用）。
 *
 * 旋律（パルス1）と低音（三角波）は奪わない。優先度：高い音が鳴っているあいだ、低い音はそのチャンネルを奪えない。
 * 続けて起きた音は src/ui/audio/cues.ts の cueTimeline が順番に鳴らす。長さや優先度を変えたら、そこの間も見直す（テストで確かめる）。
 */
import type { ChannelId, Instrument, SfxData } from '../driver';
import { hold, looped, ramp, stretch } from './macros';

const fade = (from: number, frames: number): number[] => ramp(from, 0, frames);
/** ふくらんで消える */
const swell = (peak: number, up: number, down: number): number[] => [...ramp(1, peak, up), ...fade(peak, down)];

/** 1行＝1フレーム（1/60秒）の効果音 */
export function fx(id: string, title: string, priority: number, note: string, instruments: Record<string, Instrument>, parts: Partial<Record<ChannelId, string>>): SfxData {
  const first = Object.keys(instruments)[0] ?? 'dmc';
  return {
    id,
    title,
    note,
    speed: 1,
    loop: false,
    priority,
    instruments: { ...instruments, dmc: {} },
    tracks: Object.entries(parts).map(([ch, notes]) => ({ ch: ch as ChannelId, inst: ch === 'dpcm' ? 'dmc' : first, notes })),
  };
}

const LIST: readonly SfxData[] = [
  // ── UI ──
  fx('cursor', 'カーソル移動', 1, '爪で木をつつくような、ごく小さな「コッ」', {
    tap: { vol: hold(11, 7, 4, 2, 0), duty: hold(1), arp: hold(0, -5, -9) },
  }, { p2: 'd3:5' }),
  fx('decide', '決定', 2, '重い留め金が落ちる「ゴトッ」（低い2つの音と、こもったノイズ）', {
    latch: { vol: hold(11, 9, 6, 3, 1, 0), duty: hold(2), arp: hold(0, -2, -5, -7) },
    drop: { vol: hold(12, 10, 8, 6, 5, 4, 3, 2, 1, 0), duty: hold(2), arp: hold(0, -1, -3, -4) },
    wood: { vol: hold(9, 5, 2, 0) },
    wood2: { vol: hold(11, 7, 4, 2, 1, 0) },
  }, { p2: '@latch e3:4 @drop a2:12', noise: '@wood n6:4 @wood2 n4:12' }),
  fx('cancel', 'キャンセル', 2, '引き戻すように沈む、鈍い音（半音下がって消える）', {
    back: { vol: hold(11, 10, 8, 6, 5, 4, 3, 2, 1, 0), duty: hold(1) },
  }, { p2: 'c3:4 p40 b2:10' }),
  fx('menuOpen', 'メニュー表示', 2, '布の袋を開く衣ずれと、かすかな低い音', {
    low: { vol: hold(...swell(6, 4, 9)), duty: hold(2) },
    cloth: { vol: hold(2, 4, 6, 7, 5, 4, 5, 4, 3, 2, 1, 0), arp: hold(-1, 0, 1, 1, 0, 0, 1, 0, -1) },
  }, { p2: '@low a2:14', noise: '@cloth n6:14' }),
  fx('denied', '選択不可', 2, 'のどの奥で鳴るような、低くにごった「グッ、グッ」（半音がぶつかる）', {
    growl: { vol: hold(12, 12, 10, 7, 0), duty: hold(0), arp: looped([0, 1], 0) },
  }, { p2: 'a1:5 r:4 a1:9' }),
  fx('itemGet', 'アイテム取得', 3, '重い鉄の部品を手に取る「ゴトン」と、低く残る不安定な響き', {
    hum: { vol: hold(...swell(9, 5, 34)), duty: hold(1) },
  }, { p2: '~14,4 e3:7 g3:33', dpcm: '$iron:40' }),
  fx('itemUse', 'アイテム使用', 3, '布を2回こすり、こらえた息を吐く', {
    rub: { vol: hold(2, 5, 8, 7, 5, 3, 1, 0), arp: hold(-1, 0, 1, 1, 0, -1) },
  }, { noise: 'n6:9 n5:9 r:30', dpcm: 'r:10 $breath:38' }),

  // ── 戦闘 ──
  fx('punch', '素手攻撃', 5, '「シュッ」と短く風を切り、「パシッ」と乾いた一発', {
    air: { vol: hold(5, 9), arp: hold(-1, 0) },
    smack: { vol: hold(12, 8, 5, 3, 1, 0), arp: hold(1, 0, -2, -4, -5) },
    pop: { vol: hold(11, 8, 5, 3, 1, 0), duty: hold(2), arp: hold(0, -7, -14, -20, -24) },
  }, { p2: 'r:2 @pop a4:8', noise: '@air n9:2 @smack n11:8', dpcm: 'r:2 $punch:8' }),
  fx('blade', '刃物攻撃', 5, '「シャッ」と鋭く走る風切り → 「ザクッ」と切れて、すぐ止まる', {
    swish: { vol: hold(4, 9, 13, 10), arp: hold(-2, 0, 1, 2) },
    cut: { vol: hold(15, 11, 7, 4, 6, 4, 3, 2, 1, 0), arp: hold(0, -1, -2, -4, -3, -4, -5) },
    edge: { vol: hold(11, 8, 5, 2, 0), duty: hold(0), arp: hold(0, -4, -9, -15) },
  }, { p2: 'r:4 @edge e5:12', noise: '@swish n11:4 @cut n13:12', dpcm: 'r:4 $punch:12' }),
  fx('blunt', '鈍器攻撃', 5, '短い振り → 「ガツッ」と硬く当たる。重さは残し、長い響きは切る', {
    air: { vol: hold(4, 7, 9), arp: hold(-2, -1, 0) },
    slam: { vol: hold(14, 11, 7, 5, 6, 4, 3, 2, 1, 1, 0), arp: hold(1, 0, -2, -4, -2, -4, -5) },
    knock: { vol: hold(12, 10, 7, 4, 2, 1, 0), duty: hold(2), arp: hold(0, -5, -10, -15, -19) },
  }, { p2: 'r:3 @knock e4:13', noise: '@air n7:3 @slam n10:13', dpcm: 'r:3 $crush:13' }),
  fx('pistol', '拳銃', 6, '「パンッ」と鋭くはじけ、短い響きだけを残して切れる', {
    shot: { vol: hold(15, 15, 11, 8, 6, 5, 4, 3, 3, 2, 2, 1, 1, 1, 0), arp: hold(0, 0, -2, -3, -4, -4, -5, -5, -6) },
    crack: { vol: hold(15, 12, 7, 3, 0), duty: hold(1), arp: hold(0, -9, -18, -27) },
  }, { p2: '@crack c6:22', noise: 'n13:22', dpcm: '$blast:22' }),
  fx('shotgun', '散弾銃', 6, '「ドパンッ」と広がる破裂 → 「ジャ、コッ」と素早い操作音', {
    shot: { vol: hold(...stretch([15], 3), ...ramp(13, 0, 22)), arp: hold(0, 0, -1, -1, -2, -2, -3, -4, -4, -5, -5, -6) },
    pump: { vol: hold(12, 7, 3, 0) },
    crack: { vol: hold(15, 13, 9, 5, 2, 0), duty: hold(2), arp: hold(0, -7, -14, -21, -26) },
    click: { vol: hold(9, 5, 2, 0), duty: hold(1), arp: hold(0, -5, -9) },
  }, { p2: '@crack g5:8 r:20 @click a4:6 e4:10', noise: '@shot n12:28 @pump n11:6 n9:10', dpcm: '$blast:15 r:13 $rap:16' }),
  fx('hit', '攻撃命中', 5, '「バシッ」と弾ける、乾いた手ごたえ', {
    slap: { vol: hold(12, 8, 5, 6, 4, 3, 2, 1, 0), arp: hold(0, -1, -3, -1, -4, -5) },
    drop: { vol: hold(10, 7, 4, 2, 1, 0), duty: hold(2), arp: hold(0, -6, -12, -17, -22) },
  }, { p2: '@drop c5:10', noise: '@slap n12:10', dpcm: '$punch:10' }),
  fx('miss', '攻撃失敗', 5, '「ヒュッ」と素早く空を切る風の音だけ', {
    air: { vol: hold(3, 8, 12, 13, 9, 5, 3, 1, 0), arp: hold(-2, 0, 1, 2, 1, 0, -1, -2) },
  }, { noise: 'n7:11' }),
  fx('critical', 'クリティカル', 7, '「バキッ」と裂ける鋭い一撃 → 低く濁った余韻を短く残す', {
    split: { vol: hold(15, 14, 10, 6), duty: hold(1), arp: hold(0, -8, -16, -24) },
    gnarl: { vol: hold(12, 11, 9, 7, 5, 4, 3, 2, 1, 1, 0), duty: hold(1), arp: looped([0, 6, 1], 0) },
    crack: { vol: hold(15, 15, 9), arp: hold(0, 0, -2) },
    smash: { vol: hold(15, 12, 8, 6, 8, 5, 4, 3, 2, 2, 1, 1, 0), arp: hold(0, -1, -3, -4, -2, -4, -5, -6) },
  }, { p2: '@split b5:4 @gnarl g2:16', noise: '@crack n13:3 @smash n12:17', dpcm: '$blast:8 $punch:12' }),
  fx('damage', '被ダメージ', 7, '「ザッ」と切りつけられる音と、息が詰まって落ちる短い声', {
    hurt: { vol: hold(13, 12, 10, 9, 7, 6, 5, 4, 3, 2, 1, 0), duty: hold(1), arp: hold(0, 1, -3, -2, -7, -6, -11, -10, -15, -14, -18) },
    crunch: { vol: hold(14, 10, 6, 9, 5, 4, 3, 2, 1, 0), arp: hold(0, -1, -4, -1, -4, -5) },
  }, { p2: '@hurt g4:14', noise: '@crunch n12:14', dpcm: '$punch:14' }),
  fx('dodge', '回避', 5, '「サッ」と身をひるがえし、「タッ」と床を蹴る', {
    foot: { vol: hold(7, 5, 2, 1, 0), duty: hold(2), arp: hold(0, -6, -11) },
    cloth: { vol: hold(4, 8, 11, 7, 3, 1), arp: hold(-2, 0, 1, 1, 0, -1) },
    floor: { vol: hold(8, 5, 2, 1, 0), arp: hold(0, -2, -3) },
  }, { p2: 'r:6 @foot g4:6', noise: '@cloth n11:6 @floor n9:6' }),
  fx('appear', '感染者出現', 7, '低いうめきが近づき、半音と三全音の濁った音がふくらむ', {
    dread: { vol: hold(...ramp(3, 13, 14), ...stretch([12], 6), ...fade(12, 28)), duty: hold(0), arp: looped([0, 1, 6, 1], 0) },
    dark: { vol: hold(...ramp(1, 6, 16), ...fade(6, 30)) },
  }, { p2: '@dread ~30,7 a2:48', noise: '@dark n2:48', dpcm: '$groan:48' }),
  fx('scream', '感染者の叫び', 8, '割れた太い叫び（のどがつぶれた低い声）。金切り声ではない', {
    wail: { vol: hold(...ramp(2, 9, 8), ...stretch([9], 18), ...fade(9, 24)), duty: hold(0) },
    rasp: { vol: hold(...ramp(1, 6, 8), ...stretch([6, 4, 6, 3], 5), ...fade(5, 22)), arp: looped([0, -1, 0, 1], 0) },
  }, { p2: '@wail ~80,9 b2:4 p90 b3:22 p14 b2:24', noise: '@rasp n6:50', dpcm: '$howl:50' }),
  fx('kill', '敵撃破', 5, '息が抜けるように沈み、ひざと体が床に落ちる', {
    fall: { vol: hold(...fade(11, 22)), duty: hold(2) },
    dust: { vol: hold(9, 7, 5, 4, 3, 2, 1, 0), arp: hold(0, -1, -2) },
  }, { p2: '@fall p45 g3:2 g1:26 r:4', noise: 'r:12 @dust n3:20', dpcm: '$collapse:32' }),
  fx('lastFall', 'とどめ（最後の敵が倒れる）', 6, '最後の一撃 → 長く下がるうめき → 体が落ちる音。曲が止まったなかに響く', {
    drop: { vol: hold(...ramp(6, 11, 6), ...fade(11, 26)), duty: hold(1) },
    blow: { vol: hold(14, 10, 6, 4, 2, 1, 0), arp: hold(0, -1, -2) },
    dust: { vol: hold(9, 8, 6, 5, 4, 3, 3, 2, 2, 1, 1, 0), arp: hold(0, -1, -2, -3) },
  }, { p2: 'r:8 @drop ~25,6 p22 c3:3 a1:29 r:26', noise: '@blow n5:8 r:18 @dust n3:14 n2:26', dpcm: '$crush:16 $collapse:50' }),
  fx('battleEnd', '戦闘終了', 3, '張りつめたものがほどける、低く長い息のような3音', {
    breath: { vol: hold(...ramp(5, 11, 4), 11, 10, 10, 9, 8, ...fade(8, 34)), duty: hold(1) },
  }, { p2: '~12,4 e3:10 d3:10 a2:42' }),

  // ── 探索・イベント ──
  fx('door', 'ドア開閉', 3, '古い戸が長くきしみ、重く閉まる', {
    air: { vol: hold(...swell(3, 16, 20)) },
    shut: { vol: hold(12, 9, 6, 4, 2, 1, 0), arp: hold(0, -1, -2) },
  }, { noise: '@air n2:36 @shut n4:22', dpcm: '$creak:36 $slam:22' }),
  fx('locked', '施錠されたドア', 3, '重い取っ手を2度ゆするが、開かない', {
    rattle: { vol: hold(11, 7, 4, 2, 0), arp: hold(0, -1, -2) },
  }, { noise: 'n6:6 n5:12 n6:6 n5:18', dpcm: '$iron:18 $iron:24' }),
  fx('unlock', '鍵の解除', 3, 'さびた鍵がざらりと回り、鈍く落ちる', {
    grit: { vol: hold(4, 6, 3, 6, 4, 7, 3, 5, 2, 0), arp: looped([0, 1, -1], 0) },
    clack: { vol: hold(12, 8, 5, 3, 1, 0), arp: hold(0, -1, -2) },
    fall: { vol: hold(8, 6, 4, 2, 0), duty: hold(2), arp: hold(0, -3, -6) },
  }, { p2: 'r:12 @fall d3:14', noise: '@grit n5:12 @clack n6:14', dpcm: 'r:12 $rap:14' }),
  fx('step', '足音', 2, 'かかと、つま先の順に踏む、砂まじりの低い音', {
    foot: { vol: hold(15, 11, 7, 3, 2, 6, 9, 6, 3, 1, 0), arp: hold(0, -1, -1, -1, 0, 1, 1, 0) },
  }, { noise: 'n4:12' }),
  fx('glass', 'ガラス破損', 5, '厚いガラスが割れて足もとに崩れる。きらめきを抑えた、濁った音', {
    chip: { vol: hold(6, 4, 2, 0), duty: hold(0) },
    crash: { vol: hold(15, 12, 8, 11, 7, 9, 5, 7, 4, 6, 3, 5, 3, 4, 2, 3, 2, 2, 1, 1, 1, 0), arp: hold(0, 0, -1, 0, -2, -1, -3, -1, -3, -2, -4, -2, -4, -3, -5, -3) },
  }, { p2: 'r:3 @chip e4:4 bb3:5 d4:4 g#3:16', noise: '@crash n9:32', dpcm: '$meat:32' }),
  fx('found', '物資発見', 3, '布や紙をかき分ける音と、手にふれた小さな低い音', {
    touch: { vol: hold(12, 10, 8, 6, 5, 4, 3, 2, 1, 0), duty: hold(1) },
    rustle: { vol: hold(3, 6, 4, 7, 5, 3, 5, 3, 2, 1, 0), arp: hold(0, 1, 0, 1, 1, 0, 0, -1) },
  }, { p2: 'r:10 @touch a2:5 e3:13', noise: '@rustle n6:28' }),
  fx('warning', '危険警告', 6, '低くゆがむサイレン（三全音を2往復）。遠くの防災放送のよう', {
    siren: { vol: hold(...ramp(6, 13, 4), 13, 12, 12, 11, 11, 10), duty: hold(1) },
  }, { p2: '~20,8 bb2:2 p75 e3:10 bb2:12 e3:12 bb2:12 r:2' }),
  fx('heartbeat', '心臓の鼓動', 1, '胸の内側から聞こえる、重い「ドッ、クン」', {}, { dpcm: '$pulse:26' }),
  fx('infection', '感染進行', 6, '体の中で泡立つ音と、ゆがんで沈む低い声のような音', {
    warp: { vol: hold(...ramp(3, 11, 12), ...stretch([11], 14), ...fade(11, 26)), duty: hold(1), arp: looped([0, 0, 1, 1], 0) },
    rumble: { vol: hold(...swell(7, 14, 36)) },
  }, { p2: '@warp ~90,5 d3:10 p6 f#2:44', noise: '@rumble n1:54', dpcm: '$gurgle:54' }),
  fx('despairUp', '絶望値上昇', 4, '半音ずり落ちる低いため息と、床下を抜ける風', {
    sigh: { vol: hold(...ramp(2, 11, 14), ...stretch([10], 10), ...fade(10, 34)), duty: hold(0) },
    wind: { vol: hold(...swell(5, 24, 34)), arp: hold(...ramp(0, 2, 24), ...ramp(2, -1, 30)) },
  }, { p2: '@sigh ~28,3 c3:16 p4 b2:44', noise: '@wind n2:60' }),
  fx('questDone', 'クエスト達成', 4, '遠くで低い鐘が1つ鳴る。終わったことだけを告げる', {
    toll: { vol: hold(...ramp(4, 9, 5), 10, 9, 9, 8, ...fade(8, 42)), duty: hold(1) },
  }, { p2: '~8,3 d3:14 a2:52', dpcm: '$bell:66' }),
  fx('death', 'プレイヤー死亡', 9, '体が倒れ、長くうめきながら底へ沈んでいく', {
    sink: { vol: hold(...stretch([13], 14), ...fade(13, 52)), duty: hold(1), arp: looped([0, 0, 0, 1, 1, 1], 0) },
    dust: { vol: hold(...ramp(11, 5, 12), ...fade(5, 50)), arp: hold(...ramp(0, -3, 40)) },
  }, { p2: '@sink ~40,4 p14 e3:4 a1:64', noise: 'r:10 @dust n3:58', dpcm: '$collapse:68' }),

  // ── このゲームだけの音 ──
  fx('molotov', '火炎瓶', 5, '瓶が鈍く割れ、低い轟きとともに火が立ち上がる', {
    smash: { vol: hold(15, 11, 7, 9, 5, 6, 3, 0), arp: hold(0, -1, -2, 0, -3, -1, -4) },
    fire: { vol: hold(...ramp(3, 12, 12), ...stretch([11, 12, 9, 11, 8, 10], 3), ...fade(9, 28)), arp: looped([0, 0, 1, 0, -1, 0, 1, 1, 0, -1], 0) },
  }, { noise: '@smash n9:8 @fire n3:56', dpcm: '$meat:8 $roar:56' }),
  fx('levelUp', 'レベルアップ', 4, '強い鼓動が1つ打ち、低い音が2段だけ太くなる（生きのびた手ごたえ）', {
    grow: { vol: hold(...ramp(6, 13, 6), 13, 12, 12, 11, ...fade(11, 30)), duty: hold(0) },
  }, { p2: 'a1:9 e2:9 a2:36', dpcm: '$pulse:54' }),
  fx('recruit', '仲間が加わる', 4, '息をつき、低くやわらかな2音が寄りそう。明るさは出さず、わずかな温度だけ', {
    warm: { vol: hold(...ramp(4, 12, 7), 12, 11, 10, 10, 9, ...fade(9, 38)), duty: hold(2) },
  }, { p2: '~8,4 d3:12 a3:12 g3:40' }),
  fx('companionLost', '仲間が去る・亡くなる', 5, '下がりきらない短調の3音と、遠くの低い鐘', {
    loss: { vol: hold(...ramp(3, 10, 7), ...stretch([10], 6), ...fade(10, 42)), duty: hold(2) },
  }, { p2: '~16,3 eb3:12 d3:12 a2:42', dpcm: 'r:4 $bell:62' }),

  // ── 物語の場面 ──
  fx('knock', '戸を叩く音', 4, '厚い戸を、こぶしで同じ間に3回。最後に、返事を待つ間があく', {
    wood: { vol: hold(9, 5, 2, 0), duty: hold(2), arp: hold(0, -3, -6) },
    skin: { vol: hold(9, 5, 2, 0), arp: hold(0, -1) },
  }, { p2: '@wood c3:6 r:17 c3:6 r:17 c3:6 r:8', noise: '@skin n5:6 r:17 n5:6 r:17 n5:6 r:8', dpcm: '$rap:23 $rap:23 $rap:14' }),
  fx('jump', '驚かせる音', 9, '静けさを破る一撃：床が抜けるような低音、つぶれた叫び、ぶつかり合う低い和音', {
    stab: { vol: hold(...stretch([15], 14), ...fade(14, 44)), duty: hold(1), arp: looped([0, 1, 6, 7], 0) },
    burst: { vol: hold(15, 15, 14, 13, 12, 11, 10, ...fade(9, 40)), arp: hold(...ramp(0, -7, 34)) },
  }, { p2: '@stab a2:16 p8 e2:44', noise: '@burst n9:60', dpcm: '$shock:60' }),
  fx('chime', '院内放送のチャイム', 4, '低い「ポーン」が1つだけ。最後に半音下がって濁る', {
    tone: { vol: hold(...ramp(5, 11, 3), ...stretch([10, 9], 8), ...fade(9, 48)), duty: hold(2) },
  }, { p2: '~6,3 e4:50 d#4:18' }),
  fx('doorbell', '呼び鈴', 4, '「ピン・ポーン」の2音（長3度下がる）。電池が切れかけたように低く、わずかにゆれる', {
    bell: { vol: hold(12, 11, 10, 9, 9, 8, 8, 7, 7, ...fade(7, 42)), duty: hold(2) },
  }, { p2: 'd#4:22 ~10,4 b3:46' }),
  fx('schoolbell', '学校のチャイム', 4, '「キン・コン・カン・コン」の4音を1オクターブ低く。機械が古く、少しずつ間のびする', {
    bell: { vol: hold(11, 10, 10, 9, 8, 8, 7, ...fade(7, 30)), duty: hold(2) },
  }, { p2: '~10,3 a3:14 f3:15 g3:16 c3:23' }),
  fx('firebell', '半鐘', 5, '火の見櫓の鐘を続けて3回たたく。鉄の打つ音と、にごった響き', {
    ring: { vol: hold(13, 11, 9, 8, 7, 6, 5, 5, 4, 4, 3, 3, 2, 2, 1, 0), duty: hold(0, 1), arp: looped([0, 6], 0) },
    hit: { vol: hold(10, 5, 2, 0), arp: hold(0, -2) },
  }, { p2: 'a#3:21 a#3:21 a#3:26', noise: '@hit n8:21 n8:21 n8:26', dpcm: '$iron:21 $iron:21 $iron:26' }),

  // ── 起動画面 ──
  fx('powerOn', '電源を入れる', 3, '固いスイッチを押しこむ「カチッ」と、低くうなりだす電気の音', {
    hum: { vol: hold(0, 0, 0, ...ramp(4, 13, 8), ...fade(13, 16)), duty: hold(0), arp: looped([0, 0, 1, 1], 0) },
    click: { vol: hold(15, 9, 3, 0) },
  }, { p2: '@hum a1:27', noise: '@click n8:4 n5:6 r:17' }),
  fx('boot', '起動音', 4, '電池の切れかけた機械が、無理に鳴らす低い音。にごって、下がりきらずに消える。奥で鐘が鳴る', {
    sag: { vol: hold(...ramp(8, 14, 3), 13, 12, 12, 11, 11, 10, 10, ...fade(10, 52)), duty: hold(1), arp: looped([0, 0, 1, 0, 0, -1], 0) },
    crackle: { vol: hold(7, 2, 0, 0, 5, 1, 0, 0, 0, 3, 0, 0, 0, 0, 0, 2, 0) },
  }, { p2: '~18,3 a3:10 p9 e3:56', noise: '@crackle n6:20 r:46', dpcm: '$bell:66' }),
];

/** 高めでキレのよい音にした戦闘の10種（音の高さの決めごとの例外） */
export const SHARP: ReadonlySet<string> = new Set(['punch', 'blade', 'blunt', 'pistol', 'shotgun', 'hit', 'miss', 'critical', 'damage', 'dodge']);

/** ゲームの効果音（idごと） */
export const SFX: Record<string, SfxData> = Object.fromEntries(LIST.map((s) => [s.id, s]));

/** 効果音の一覧（試聴画面に出す）。指示書の33種と、このゲームだけの13種 */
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
  {
    group: '起動画面',
    items: [
      { id: 'powerOn', name: '電源を入れる' },
      { id: 'boot', name: '起動音' },
    ],
  },
];
