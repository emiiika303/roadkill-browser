/** 一度使ってもらえば、もう目立たせなくていい案内の記録（ゲームの保存とは別）。いまは上の欄の「詳細」だけ */
const KEY = 'roadkill.hints.hud.v1';

export function hudHintDone(): boolean {
  try {
    return window.localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

export function markHudHint(): void {
  try {
    window.localStorage.setItem(KEY, '1');
  } catch {
    // 覚えられなくても遊べる（次に開いたときも、目立たせる）
  }
}
