/**
 * 導入の話の見本（美穂の1人分を、くり返し読めるページ）。ゲーム本編のビルドには入らない。
 */
import '../style.css';
import '../combatsample/style.css';
import { CONTENT as c } from '../core/content';
import { newRun } from '../core/engine';
import type { RunState } from '../core/types';
import { mountGame } from '../ui/game';
import { prologueRead } from '../ui/prologue';

const WHO = 'miho';
const app = document.getElementById('app') as HTMLElement;
let ctl: AbortController | null = null;

function menu(): void {
  ctl?.abort();
  ctl = null;
  app.innerHTML = `<main class="cs-menu"><h1>導入の話の見本</h1><p>高梨 美穂の話です。${prologueRead(WHO) ? '読み終えたので、「短く読む」も選べます。' : 'ガレージで車を見つけるところまで読めます。'}</p>
    <button type="button" class="cs-go">読む ▶</button></main>`;
  app.querySelector('.cs-go')?.addEventListener('click', play);
}

function play(): void {
  ctl = new AbortController();
  app.innerHTML = '<div class="cs-game"></div>';
  const ch = c.characters.find((x) => x.id === WHO);
  // 導入が終わったら、はじめの画面に戻る
  const watch = (run: RunState): string[] => {
    if (run.phase !== 'prologue') window.setTimeout(menu, 0);
    return [];
  };
  mountGame(app.firstElementChild as HTMLElement, newRun(c, WHO, ch?.traitSets[0]?.id ?? '', 7), menu, ctl.signal, watch);
}

menu();
