/**
 * ページの演出を、設定に合わせて弱める・止める（前半は純粋な関数）。
 * 演出を止めても、文章だけで何が起きたか分かるように、データの側で書いておく。
 */
import type { Settings } from './settings';

export type JumpLevel = 'full' | 'weak' | 'off';
type FxSettings = Pick<Settings, 'fx' | 'jump' | 'shake' | 'blink'>;

/** 驚かせる演出の強さ。同じランで一度見せたもの（seen）は、くり返さない */
export function jumpLevel(st: FxSettings, seen: boolean): JumpLevel {
  if (seen || st.fx === 'off') return 'off';
  return st.fx === 'weak' && st.jump === 'full' ? 'weak' : st.jump;
}

/** 画面が急に明るくなる・ちらつく演出（「点滅・反転」の設定で止める） */
const BLINKS: ReadonlySet<string> = new Set(['flash', 'noise', 'invert']);

/** 絵の枠に付ける演出のクラス。設定で止めたものは入らない */
export function fxClasses(fx: string, st: FxSettings): string[] {
  if (st.fx === 'off' || fx === 'blood') return [];
  if (fx === 'jump') return ['invert', 'shake'].flatMap((x) => fxClasses(x, st));
  if (fx === 'shake' && !st.shake) return [];
  if (BLINKS.has(fx) && !st.blink) return [];
  return [`fx-${fx}${st.fx === 'weak' ? '-weak' : ''}`];
}

// ---------------------------------------------------------------- 見せた「驚かせる演出」の記録（ゲームの保存とは別）
const JUMPS_KEY = 'roadkill.jumps.v1';
function readJumps(runId: string): string[] {
  try {
    const d = JSON.parse(window.localStorage.getItem(JUMPS_KEY) ?? 'null') as { runId?: unknown; keys?: unknown } | null;
    return d && d.runId === runId && Array.isArray(d.keys) ? d.keys.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}
export const jumpSeen = (runId: string, key: string): boolean => readJumps(runId).includes(key);
export function markJump(runId: string, key: string): void {
  try {
    window.localStorage.setItem(JUMPS_KEY, JSON.stringify({ runId, keys: [...new Set([...readJumps(runId), key])] }));
  } catch {
    // 覚えられなくても遊べる
  }
}
