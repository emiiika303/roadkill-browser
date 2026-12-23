/**
 * 前の効果音のうち、2026-12-22〜23にゲームで使っていた戦闘の10種（低く暗い音）。試聴ページの聴き比べ用で、ゲームでは鳴らさない。
 * ほかの音は、今のゲームの音（sfx.ts）と同じ。もっと前の音は sfx-v1.ts。
 */
import type { SfxData } from '../driver';
import { hold, looped, ramp, stretch } from './macros';
import { fx } from './sfx';

const fade = (from: number, frames: number): number[] => ramp(from, 0, frames);

const LIST: readonly SfxData[] = [
  fx('punch', '素手攻撃', 5, '短い風切りのあと、こぶしが肉に沈む音', {
    air: { vol: hold(2, 5, 6, 4), arp: hold(-2, -1, 0, 1) },
    thump: { vol: hold(13, 9, 6, 4, 2, 1, 0), arp: hold(0, -1, -2, -3) },
  }, { noise: '@air n6:4 @thump n4:12', dpcm: 'r:4 $meat:12' }),
  fx('blade', '刃物攻撃', 5, '低い風切り → 濡れたものに刺さり、引き抜く「ズッ…ズルッ」', {
    air: { vol: hold(4, 8, 11, 9), arp: hold(-2, 0, 1, 2) },
    rip: { vol: hold(14, 12, 9, 6, 4, 3, 5, 6, 5, 4, 3, 2, 1, 0), arp: hold(0, -1, -2, -3, -4, -4, -2, -2, -3, -4) },
  }, { noise: '@air n7:4 @rip n8:18', dpcm: 'r:4 $wet:18' }),
  fx('blunt', '鈍器攻撃', 5, '重い振りかぶり → 打撃と、骨の砕ける音', {
    air: { vol: hold(2, 4, 6, 7, 6, 4), arp: hold(-3, -2, -1, 0, 1, 1) },
    slam: { vol: hold(15, 12, 9, 7, 5, 4, 3, 2, 2, 1, 1, 0), arp: hold(1, 0, -1, -2, -3) },
  }, { noise: '@air n5:6 @slam n3:20', dpcm: 'r:6 $crush:20' }),
  fx('pistol', '拳銃', 6, '一瞬でつぶれる破裂と、壁にこもって残る低い響き', {
    shot: { vol: hold(15, 15, 13, 11, 9, 8, 7, 6, 5, 5, 4, 4, 3, 3, 2, 2, 2, 1, 1, 1, 0), arp: hold(0, -1, -2, -3, -4, -5, -5, -6, -6, -7, -7, -8) },
  }, { noise: 'n9:30', dpcm: '$gun:30' }),
  fx('shotgun', '散弾銃', 6, '腹に響く長い爆発 → 重い鉄の操作音', {
    shot: { vol: hold(...stretch([15], 5), ...fade(14, 34)), arp: hold(0, -1, -2, -3, -4, -4, -5, -5, -6, -6, -7, -7, -8) },
    pump: { vol: hold(9, 6, 3, 1, 0) },
  }, { noise: '@shot n9:40 @pump n5:7 n4:15', dpcm: '$gun:40 $iron:22' }),
  fx('hit', '攻撃命中', 5, '湿った打撃（ノイズが不ぞろいにつぶれる）と、低く落ちる手ごたえ', {
    drop: { vol: hold(12, 10, 7, 4, 2, 0), duty: hold(2), arp: hold(0, -3, -6, -9, -12) },
    squash: { vol: hold(15, 10, 6, 9, 6, 4, 5, 3, 2, 1, 0), arp: hold(0, -2, -3, -1, -3, -4) },
  }, { p2: '@drop c3:8 r:4', noise: '@squash n6:12' }),
  fx('miss', '攻撃失敗', 5, '重いものが空を切る、暗い風の音だけ', {
    air: { vol: hold(2, 4, 7, 9, 10, 9, 7, 5, 4, 3, 2, 1, 0), arp: hold(-3, -2, -1, 0, 0, 0, -1, -2, -2, -3, -4) },
  }, { noise: 'n5:18' }),
  fx('critical', 'クリティカル', 7, '骨が砕ける重い一撃と、低い三全音のうなり', {
    gnarl: { vol: hold(14, 14, 13, 12, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0), duty: hold(1), arp: looped([0, 6, 1], 0) },
    smash: { vol: hold(15, 15, 13, 11, 9, 8, 6, 7, 5, 4, 3, 3, 2, 2, 1, 1, 0), arp: hold(2, 0, -1, -2, -3, -4) },
  }, { p2: '@gnarl d2:24', noise: '@smash n5:24', dpcm: '$crush:24' }),
  fx('damage', '被ダメージ', 7, '息がつまるように落ちる、にごった低い音と、肉のつぶれる音', {
    hurt: { vol: hold(15, 14, 13, 12, 11, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0), duty: hold(1), arp: hold(0, 1, -1, 0, -2, -1, -4, -3, -6, -5, -8, -7, -10) },
    crunch: { vol: hold(14, 11, 8, 9, 6, 4, 3, 2, 1, 0), arp: hold(0, -1, -3, -1, -3, -4) },
  }, { p2: '@hurt d#3:18', noise: '@crunch n6:18' }),
  fx('dodge', '回避', 5, '衣ずれと、床を踏みしめる足', {
    foot: { vol: hold(8, 6, 3, 1, 0), duty: hold(2), arp: hold(0, -4, -7) },
    cloth: { vol: hold(3, 6, 8, 7, 5, 3, 2, 0), arp: hold(-1, 0, 1, 0, -1) },
    floor: { vol: hold(9, 6, 3, 1, 0) },
  }, { p2: 'r:8 @foot c3:8', noise: '@cloth n6:8 @floor n3:8' }),
];

export const SFX_V2: Record<string, SfxData> = Object.fromEntries(LIST.map((s) => [s.id, s]));

export const V2_PREFIX = 'v2_';
