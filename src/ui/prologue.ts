/**
 * 導入の話を読んだキャラの記録。2回目からは「短く読む」「飛ばす」を選べるようにする（ゲームの保存とは別）。
 */
const KEY = 'roadkill.prologue.v1';

function read(): string[] {
  try {
    const d = JSON.parse(window.localStorage.getItem(KEY) ?? 'null') as unknown;
    return Array.isArray(d) ? d.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export const prologueRead = (characterId: string): boolean => read().includes(characterId);

export function markPrologue(characterId: string): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify([...new Set([...read(), characterId])]));
  } catch {
    // 覚えられなくても遊べる（毎回、はじめから読む）
  }
}
