/** 音量の設定（純粋な関数）。この端末の保存場所に、ゲームの設定とは別に置く */
export interface SoundSettings {
  /** BGMの音量（0〜10） */
  bgm: number;
  /** 効果音の音量（0〜10） */
  sfx: number;
  mute: boolean;
}

export const SETTINGS_KEY = 'roadkill.sound.v1';
export const LEVEL_MAX = 10;
const DEFAULT_SETTINGS: SoundSettings = { bgm: 6, sfx: 7, mute: false };

function clampLevel(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(LEVEL_MAX, Math.round(v))) : fallback;
}

/** 保存された設定を読む（壊れていたら初期値） */
export function parseSettings(raw: string | null): SoundSettings {
  if (!raw) return { ...DEFAULT_SETTINGS };
  try {
    const o = JSON.parse(raw) as Partial<Record<keyof SoundSettings, unknown>>;
    return {
      bgm: clampLevel(o.bgm, DEFAULT_SETTINGS.bgm),
      sfx: clampLevel(o.sfx, DEFAULT_SETTINGS.sfx),
      mute: typeof o.mute === 'boolean' ? o.mute : false,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

/** 音量の段階 → 倍率（耳の感じ方に合わせて、小さい段階をより小さく） */
export function levelGain(level: number): number {
  return Math.pow(clampLevel(level, 0) / LEVEL_MAX, 1.7);
}

