/**
 * 効果音の新しい案（ディレクターの試聴待ち。ゲームではまだ鳴らない）。
 * 指示（2026-12-23）：戦闘の10種を、もう少し高めで、キレのよい音にする。
 *
 * 作り方：
 *   ・打つ前の「ため」を2〜3コマに詰め、いちばん大きい音を頭に置いて、すぐ切る
 *   ・頭の1〜2コマだけ高いノイズ（白い「パッ」「シュッ」）にして、すぐ低いほうへ落とす
 *   ・パルス波は、高いところから一気に落ちる短い音だけに使う。音階や「ピッ」には聞こえない
 *   ・金属的な短い周期のノイズは使わない。長さは今の音より短い（続けて鳴らす間は変えなくてよい）
 */
import type { SfxData } from '../driver';
import { hold, looped, ramp, stretch } from './macros';
import { fx, SFX } from './sfx';
import { earlierSfx } from './sfx-v1';

const LIST: readonly SfxData[] = [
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
];

/** 試聴待ちの効果音（idごと。ない音は、ゲームの音のまま） */
export const SFX_NEXT: Record<string, SfxData> = Object.fromEntries(LIST.map((s) => [s.id, s]));

export const NEXT_PREFIX = 'new_';

/** 鳴らす効果音を探す：ふつうの id はゲームの音、「v1_」は前の音、「new_」は新しい案 */
export function findSfx(id: string): SfxData | undefined {
  return SFX[id] ?? earlierSfx(id) ?? (id.startsWith(NEXT_PREFIX) ? SFX_NEXT[id.slice(NEXT_PREFIX.length)] : undefined);
}
