/**
 * 曲ごとの、ゲームボーイの音源での鳴らし方。音の並びは data/bgm.ts と同じで、ここでは音色だけを決める。
 */
import type { WaveLevel } from './apu';

/** 波形メモリに入れる波形（4ビット×32個） */
function wave(f: (t: number) => number): readonly number[] {
  const raw = Array.from({ length: 32 }, (_, i) => f((i + 0.5) / 32));
  const lo = Math.min(...raw);
  const hi = Math.max(...raw);
  return raw.map((v) => Math.round(((v - lo) / (hi - lo)) * 15));
}
/** 倍音の強さを並べて作る波形 */
const harmonics = (...amp: number[]): readonly number[] =>
  wave((t) => amp.reduce((v, a, i) => v + a * Math.sin(2 * Math.PI * (i + 1) * t), 0));

export const WAVES = {
  /** まるい低音（静かな曲） */
  soft: harmonics(1, 0.18, 0.08),
  /** こもったオルガン（中くらいの厚み） */
  organ: harmonics(1, 0.45, 0.3, 0.12),
  /** うつろな音（奇数の倍音だけ） */
  hollow: harmonics(1, 0, 0.42, 0, 0.2, 0, 0.1),
  /** ざらついた低音（戦い・危険） */
  reed: harmonics(1, 0.6, 0.45, 0.32, 0.24, 0.16, 0.1),
  /** かみつくような低音（主との戦い） */
  growl: harmonics(1, 0.75, 0.2, 0.5, 0.15, 0.35, 0.1, 0.2),
} as const;

export interface GbTone {
  wave: keyof typeof WAVES;
  /** 低音の音量の動き：[何フレーム目から, 段階]。1=100% 2=50% 3=25% */
  bass: readonly (readonly [frame: number, level: WaveLevel])[];
  /** 全体の音量（1〜8） */
  master: number;
}

const FLAT: GbTone['bass'] = [[0, 1]];
const DEFAULT_TONE: GbTone = { wave: 'organ', bass: FLAT, master: 6 };

export const GB_TONES: Record<string, GbTone> = {
  title: { wave: 'organ', bass: [[0, 1], [40, 2]], master: 6 },
  exploration: { wave: 'hollow', bass: [[0, 1], [10, 2]], master: 6 },
  indoor: { wave: 'soft', bass: [[0, 1], [60, 2]], master: 6 },
  battle: { wave: 'growl', bass: FLAT, master: 5 },
  dangerous: { wave: 'reed', bass: FLAT, master: 6 },
  safehouse: { wave: 'soft', bass: [[0, 1], [70, 2], [150, 3]], master: 6 },
  night: { wave: 'soft', bass: [[0, 1], [90, 2]], master: 6 },
  despair: { wave: 'hollow', bass: [[0, 1], [80, 2]], master: 5 },
  escape: { wave: 'reed', bass: FLAT, master: 5 },
  gameover: { wave: 'organ', bass: [[0, 1], [60, 2]], master: 5 },
  ending: { wave: 'organ', bass: [[0, 1], [24, 2]], master: 6 },
  boss: { wave: 'growl', bass: [[0, 1], [30, 2]], master: 5 },
  boss_v2: { wave: 'growl', bass: FLAT, master: 5 },
  battle_v4: { wave: 'reed', bass: FLAT, master: 5 },
  battle_v5: { wave: 'reed', bass: FLAT, master: 5 },
};

export function gbTone(songId: string): GbTone {
  return GB_TONES[songId] ?? DEFAULT_TONE;
}

/**
 * 太鼓。ゲームボーイには録音を鳴らすチャンネルがないので、当時の曲と同じように、
 * 波形メモリの音の高さを一気に落として「ドン」と鳴らし、すぐ低音に戻す（空いていれば、ノイズも短く足す）。
 */
export interface GbDrum {
  /** 1フレームごとの音の高さ（MIDIの音番号） */
  drop: readonly number[];
  level: WaveLevel;
  /** 低音が鳴っているあいだに割りこむ長さ（フレーム） */
  steal: number;
  /** 空いていれば足すノイズ：[高さ0〜15, 始まりの音量, 減る速さ] */
  noise: readonly [pitch: number, init: number, pace: number] | null;
}
const slide = (from: number, to: number, frames: number): number[] =>
  Array.from({ length: frames }, (_, i) => to + (from - to) * Math.pow(1 - i / frames, 2.2));

export const GB_DRUMS: Record<string, GbDrum> = {
  punch: { drop: slide(67, 38, 7), level: 1, steal: 4, noise: [5, 9, 1] },
  kick: { drop: slide(64, 33, 9), level: 1, steal: 5, noise: [4, 8, 1] },
  thud: { drop: slide(50, 28, 18), level: 1, steal: 6, noise: [2, 8, 2] },
  far: { drop: slide(40, 26, 26), level: 2, steal: 5, noise: [0, 5, 4] },
};
