/** 設定と、試作版の簡易セーブ（localStorage）。本格的な保存はP2（IndexedDB）で作る。 */
import type { RunState } from '../core/types';
import { CONTENT_VERSION } from '../core/version';
import { setMuted } from './sfx';

export type FxLevel = 'full' | 'weak' | 'off';

export interface Settings {
  muted: boolean;
  fx: FxLevel;
  fastText: boolean;
}

const SETTINGS_KEY = 'roadkill.settings.v1';
const SAVE_KEY = 'roadkill.p1.run.v1';

function storage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

const reduceMotion = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export const settings: Settings = (() => {
  const base: Settings = { muted: false, fx: reduceMotion ? 'weak' : 'full', fastText: false };
  try {
    const raw = storage()?.getItem(SETTINGS_KEY);
    if (raw) Object.assign(base, JSON.parse(raw) as Partial<Settings>);
  } catch {
    // 読めなければ初期値
  }
  setMuted(base.muted);
  return base;
})();

export function saveSettings(): void {
  setMuted(settings.muted);
  try {
    storage()?.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // 保存できなくても遊べる
  }
}

export const FX_LABEL: Record<FxLevel, string> = { full: '通常', weak: '弱め', off: 'なし' };

export function loadRun(): RunState | null {
  try {
    const raw = storage()?.getItem(SAVE_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as RunState;
    if (s.contentVersion !== CONTENT_VERSION || s.phase === 'result') return null;
    return s;
  } catch {
    return null;
  }
}

/** 保存に失敗したら false */
export function saveRun(s: RunState): boolean {
  try {
    if (s.phase === 'result') storage()?.removeItem(SAVE_KEY);
    else storage()?.setItem(SAVE_KEY, JSON.stringify(s));
    return true;
  } catch {
    return false;
  }
}

export function clearRun(): void {
  try {
    storage()?.removeItem(SAVE_KEY);
  } catch {
    // 何もしない
  }
}
