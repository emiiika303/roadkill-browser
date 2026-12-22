/** 操作キャラの名前・ひと言・プロフィールの見せ方（キャラ選択・人物・記録の画面で共通。純粋な関数） */
import type { CharacterDef } from '../core/types';

const esc = (t: string): string => t.replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch] ?? ch);

/** フリガナ（名前の下の行に置く） */
export const kanaHtml = (ch: CharacterDef): string => `<div class="ch-kana">${esc(ch.kana)}</div>`;

/** その人らしさが出るひと言（区切りの途中では改行しない） */
export const quoteHtml = (ch: CharacterDef): string => `<p class="ch-quote">${`「${ch.quote.map(esc).join('|')}」`.split('|').map((t) => `<span>${t}</span>`).join('')}</p>`;

/** プロフィール（改行ごとに段落） */
export const profileHtml = (ch: CharacterDef): string =>
  `<div class="ch-profile">${ch.profile.split('\n').map((t) => `<p>${esc(t)}</p>`).join('')}</div>`;
