/** 設定（localStorage）。ランの保存は store.ts（IndexedDB）。 */
import { setMuted } from './sfx';

export type FxLevel = 'full' | 'weak' | 'off';

export interface Settings {
  muted: boolean;
  fx: FxLevel;
  fastText: boolean;
}

const SETTINGS_KEY = 'roadkill.settings.v1';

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
