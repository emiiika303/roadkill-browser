/**
 * 遭遇の前置き「影」の見本（住宅街の6つを、くり返し試せるページ）。ゲーム本編のビルドには入らない。
 */
import '../style.css';
import '../combatsample/style.css';
import './style.css';
import { CONTENT as c } from '../core/content';
import { newRun, startEvent, step } from '../core/engine';
import { Rng } from '../core/rng';
import type { Ctx } from '../core/rules';
import type { RunState } from '../core/types';
import { mountGame } from '../ui/game';

const app = document.getElementById('app') as HTMLElement;
const SHADES = c.events.filter((e) => e.kind === 'shade' && e.area === 'residential');
const ANY = 'any';
type Key = 'shade' | 'who' | 'hero';
const WHO: [string, string][] = [
  [ANY, 'おまかせ'],
  ['echo', '感染者'],
  ['person', 'ふつうの人'],
  ['looter', '略奪者'],
];
const pick: Record<Key, string> = { shade: ANY, who: ANY, hero: 'aoi' };
const rng = new Rng(Date.now() % 1_000_000);
let last = '';
let ctl: AbortController | null = null;

const can = (shadeId: string, who: string): boolean =>
  who === ANY || SHADES.some((e) => (shadeId === ANY || e.id === shadeId) && e.hiddenStateRoll?.table.some((t) => t.value === who));

function meet(): RunState {
  // おまかせの時は、選んだ正体がある影から選ぶ（続けて同じ影は出さない）
  const pool = SHADES.filter((e) => (pick.shade === ANY ? e.id !== last || pick.who === 'looter' : e.id === pick.shade) && can(e.id, pick.who));
  const ev = pool[rng.int(0, pool.length - 1)] ?? SHADES[0];
  if (!ev) throw new Error('影のデータがない');
  last = ev.id;
  const hero = c.characters.find((x) => x.id === pick.hero);
  let s = step(newRun(c, pick.hero, hero?.traitSets[0]?.id ?? '', rng.int(1, 90000)), { type: 'begin' }, c);
  while (s.phase === 'notice') s = step(s, { type: 'ackNotice' }, c);
  s.locationId = 'residential';
  const ctx: Ctx = { s, c, rng: Rng.fromState(s.rng), changes: [] };
  startEvent(ctx, ev);
  if (pick.who !== ANY && s.event) s.event.hidden['who'] = pick.who;
  s.rng = ctx.rng.toState();
  return s;
}

function menu(): void {
  ctl?.abort();
  ctl = null;
  const group = (key: Key, title: string, list: [string, string][]): string =>
    `<fieldset><legend>${title}</legend>${list
      .map(([v, label]) => {
        const off = key === 'who' && !can(pick.shade, v);
        return `<label><input type="radio" name="${key}" value="${v}"${pick[key] === v ? ' checked' : ''}${off ? ' disabled' : ''}><span>${label}</span></label>`;
      })
      .join('')}</fieldset>`;
  app.innerHTML = `<main class="cs-menu ss-menu"><h1>「影」の見本</h1><p>住宅街で、だれか分からない人影に出会います。</p>
    <button type="button" class="cs-go">影に出会う ▶</button>
    ${group('shade', '影', [[ANY, 'おまかせ'], ...SHADES.map((e): [string, string] => [e.id, e.title])])}
    ${group('who', '正体', WHO)}<p class="ss-note">「おまかせ」は、ゲームと同じ割合で決まります。略奪者は「荷物」にだけ出ます。</p>
    ${group('hero', '主人公', c.characters.map((x): [string, string] => [x.id, x.name]))}</main>`;
  app.querySelectorAll('input').forEach((x) =>
    x.addEventListener('change', () => {
      pick[x.name as Key] = x.value;
      if (x.name !== 'shade') return;
      if (!can(pick.shade, pick.who)) pick.who = ANY;
      app.querySelectorAll<HTMLInputElement>('input[name="who"]').forEach((w) => {
        w.disabled = !can(pick.shade, w.value);
        w.checked = w.value === pick.who;
      });
    }),
  );
  app.querySelector('.cs-go')?.addEventListener('click', play);
  window.scrollTo(0, 0);
}

function play(): void {
  ctl = new AbortController();
  app.innerHTML = '<div class="cs-game"></div>';
  // 影の場面と戦闘が終わったら、選ぶ画面に戻る
  const watch = (run: RunState): string[] => {
    if (run.phase !== 'event' && run.phase !== 'combat') window.setTimeout(menu, 0);
    return [];
  };
  mountGame(app.firstElementChild as HTMLElement, meet(), menu, ctl.signal, watch);
}

menu();
