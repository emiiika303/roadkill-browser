/**
 * 導入の話の見本（5人分を、くり返し読めるページ）。ゲーム本編のビルドには入らない。
 */
import '../style.css';
import '../combatsample/style.css';
import './style.css';
import { CONTENT as c } from '../core/content';
import { newRun } from '../core/engine';
import type { RunState } from '../core/types';
import { mountGame } from '../ui/game';
import { prologueRead } from '../ui/prologue';

const app = document.getElementById('app') as HTMLElement;
let ctl: AbortController | null = null;

function menu(): void {
  ctl?.abort();
  ctl = null;
  app.innerHTML = `<main class="cs-menu"><h1>導入の話の見本</h1><p>だれの話を読みますか。読み終えた人は、「短く読む」も選べます。</p>
    <div class="ps-list">${c.characters.map((x) => `<button type="button" class="cs-go" data-id="${x.id}">${x.name}（${x.job}）${prologueRead(x.id) ? '　読了' : ''}</button>`).join('')}</div></main>`;
  app.querySelectorAll<HTMLButtonElement>('.cs-go').forEach((b) => b.addEventListener('click', () => play(b.dataset.id ?? '')));
}

function play(id: string): void {
  ctl = new AbortController();
  app.innerHTML = '<div class="cs-game"></div>';
  const ch = c.characters.find((x) => x.id === id);
  // 導入が終わったら、はじめの画面に戻る
  const watch = (run: RunState): string[] => {
    if (run.phase !== 'prologue') window.setTimeout(menu, 0);
    return [];
  };
  mountGame(app.firstElementChild as HTMLElement, newRun(c, id, ch?.traitSets[0]?.id ?? '', 7), menu, ctl.signal, watch);
}

menu();
