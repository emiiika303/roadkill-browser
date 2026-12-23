/** 設定（localStorage）。ランの保存は store.ts（IndexedDB）。 */
import { clampLevel, setLevels } from './audio/output';

export type FxLevel = 'full' | 'weak' | 'off';

export interface Settings {
  /** BGMの音量（0〜5。0は消音） */
  bgm: number;
  /** 効果音の音量（0〜5。0は消音） */
  sfx: number;
  fx: FxLevel;
  /** ジャンプスケア（驚かせる演出）：標準・軽減・なし */
  jump: FxLevel;
  /** 画面の揺れ */
  shake: boolean;
  /** 点滅・反転 */
  blink: boolean;
  fastText: boolean;
  /** イベントと車の修理で、サイコロを自分で振る（なしなら、すぐに結果を出す） */
  dice: boolean;
  /** 戦闘の1ターンを、大きな欄で語る（見本。まだ設定の画面には出していない。保存もしない） */
  tell?: boolean;
}

const SETTINGS_KEY = 'roadkill.settings.v1';
const DEFAULT_LEVEL = 3;

function storage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

const reduceMotion = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** 保存された設定を読む。前の版の「おと：オン／オフ」（muted）は、オフなら0、オンなら3として読む */
export function readSettings(raw: unknown, base: Settings): Settings {
  const out = { ...base };
  if (!raw || typeof raw !== 'object') return out;
  const r = raw as Record<string, unknown>;
  const old = r['muted'] === true ? 0 : DEFAULT_LEVEL;
  out.bgm = clampLevel(r['bgm'], old);
  out.sfx = clampLevel(r['sfx'], old);
  if (r['fx'] === 'full' || r['fx'] === 'weak' || r['fx'] === 'off') out.fx = r['fx'];
  if (r['jump'] === 'full' || r['jump'] === 'weak' || r['jump'] === 'off') out.jump = r['jump'];
  if (typeof r['shake'] === 'boolean') out.shake = r['shake'];
  if (typeof r['blink'] === 'boolean') out.blink = r['blink'];
  if (typeof r['fastText'] === 'boolean') out.fastText = r['fastText'];
  if (typeof r['dice'] === 'boolean') out.dice = r['dice'];
  return out;
}

export const settings: Settings = (() => {
  let s: Settings = { bgm: DEFAULT_LEVEL, sfx: DEFAULT_LEVEL, fx: reduceMotion ? 'weak' : 'full', jump: reduceMotion ? 'weak' : 'full', shake: !reduceMotion, blink: !reduceMotion, fastText: false, dice: true };
  try {
    const raw = storage()?.getItem(SETTINGS_KEY);
    if (raw) s = readSettings(JSON.parse(raw), s);
  } catch {
    // 読めなければ初期値
  }
  setLevels(s.bgm, s.sfx);
  return s;
})();

export function saveSettings(): void {
  setLevels(settings.bgm, settings.sfx);
  try {
    storage()?.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // 保存できなくても遊べる
  }
}

export const FX_LABEL: Record<FxLevel, string> = { full: '通常', weak: '弱め', off: 'なし' };
export const JUMP_LABEL: Record<FxLevel, string> = { full: '標準', weak: '軽減', off: 'なし' };
