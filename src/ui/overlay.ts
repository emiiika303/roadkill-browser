/**
 * 画面に重ねて開く欄（戦闘の語り・大きな戦闘ログ）。
 * 開いているあいだは、ほかの欄を「押せない」状態（inert）にする。
 * 閉じる時は、必ず全部を元に戻す。1つでも残すと、次に開いた時にボタンも指のスクロールも効かなくなる
 */
export interface Holder {
  readonly children: ArrayLike<object>;
}
const each = (screen: Holder, f: (el: { inert?: boolean }) => void): void => Array.from(screen.children).forEach((el) => f(el as { inert?: boolean }));

/** 重ねた欄だけを押せるようにする */
export const holdOthers = (screen: Holder, open: object): void => each(screen, (el) => (el.inert = el !== open));

/** 全部を押せるように戻す */
export const releaseAll = (screen: Holder): void => each(screen, (el) => (el.inert = false));
