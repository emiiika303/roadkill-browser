/**
 * 戦闘の語りの見本（帰宅者との戦いだけを、くり返し試せるページ）。ゲーム本編のビルドには入らない。
 */
import '../style.css';
import './style.css';
import { startCombat } from '../core/combat';
import { CONTENT as c } from '../core/content';
import { newRun, step } from '../core/engine';
import { Rng } from '../core/rng';
import type { Ctx } from '../core/rules';
import type { RunState } from '../core/types';
import { mountGame } from '../ui/game';
import { settings } from '../ui/settings';

const app = document.getElementById('app') as HTMLElement;
const WEAPONS: [string, string][] = [
  ['w_wrench', '軽い：レンチ'],
  ['w_crowbar', 'ふつう：バール'],
  ['w_iron_pipe', '重い：鉄パイプ'],
  ['', '素手'],
];
const STARTS: ['first' | 'normal' | 'ambush', string][] = [
  ['normal', 'ふつう'],
  ['first', '先制'],
  ['ambush', '不意打ち'],
];
const TELLS: [string, string][] = [
  ['1', '大きな欄で1行ずつ'],
  ['', '今のログの欄のまま'],
];
const pick = { weapon: 'w_crowbar', start: 'normal' as (typeof STARTS)[number][0], tell: '1' };
let seed = (Date.now() % 90000) + 1;
let ctl: AbortController | null = null;

function fight(): RunState {
  let s = newRun(c, 'aoi', 'aoi_a', seed++);
  s = step(s, { type: 'begin' }, c);
  while (s.phase === 'notice') s = step(s, { type: 'ackNotice' }, c);
  s.companions = [];
  s.locationId = 'residential';
  s.equipment.weapon = pick.weapon ? { itemId: pick.weapon, qty: 1, durability: 30 } : null;
  const ctx: Ctx = { s, c, rng: Rng.fromState(s.rng), changes: [] };
  startCombat(ctx, { enemies: ['EN01'], start: pick.start });
  if (s.combat) s.combat.reinforcements = 9; // 見本では、ほかの敵を増やさない
  s.rng = ctx.rng.toState();
  s.phase = 'combat';
  return s;
}

function menu(): void {
  ctl?.abort();
  ctl = null;
  const group = <T extends string>(key: 'weapon' | 'start' | 'tell', title: string, list: [T, string][]): string =>
    `<fieldset><legend>${title}</legend>${list
      .map(([v, label]) => `<label><input type="radio" name="${key}" value="${v}"${pick[key] === v ? ' checked' : ''}><span>${label}</span></label>`)
      .join('')}</fieldset>`;
  app.innerHTML = `<main class="cs-menu"><h1>戦闘の語りの見本</h1><p>感染者「帰宅者」1体と戦います。</p>
    ${group('weapon', '武器', WEAPONS)}${group('start', '始まり方', STARTS)}${group('tell', '語りの出し方', TELLS)}
    <button type="button" class="cs-go">戦う ▶</button></main>`;
  app.querySelectorAll('input').forEach((x) =>
    x.addEventListener('change', () => {
      (pick as Record<string, string>)[x.name] = x.value;
    }),
  );
  app.querySelector('.cs-go')?.addEventListener('click', play);
}

function play(): void {
  settings.tell = pick.tell === '1';
  ctl = new AbortController();
  app.innerHTML = '<div class="cs-game"></div>';
  // 戦いが終わって次へ進んだら（ほかの画面に移ったら）、選ぶ画面に戻る
  const watch = (run: RunState): string[] => {
    if (run.phase !== 'combat') window.setTimeout(menu, 0);
    return [];
  };
  mountGame(app.firstElementChild as HTMLElement, fight(), menu, ctl.signal, watch);
}

menu();
