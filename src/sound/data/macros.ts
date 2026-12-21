/** 音色の動き（マクロ）を作る小さな道具（純粋な関数） */
import type { Macro } from '../driver';

/** from から to へ、frames フレームかけてまっすぐ動く値の列（整数に丸める） */
export function ramp(from: number, to: number, frames: number): number[] {
  return Array.from({ length: frames }, (_, i) => Math.round(from + ((to - from) * i) / Math.max(1, frames - 1)));
}

/** 値の列を、それぞれ n フレームずつのばす */
export function stretch(seq: number[], n: number): number[] {
  return seq.flatMap((v) => Array.from({ length: n }, () => v));
}

/** 最後の値で止まる動き */
export function hold(...seq: number[]): Macro {
  return { seq };
}

/** 最後まで来たら loopFrom へ戻ってくり返す動き */
export function looped(seq: number[], loopFrom: number): Macro {
  return { seq, loop: loopFrom };
}
