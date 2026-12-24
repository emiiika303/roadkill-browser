/**
 * 遭遇の前置き「影」の見本（8か所の27個を、くり返し試せるページ）。ゲーム本編のビルドには入らない。
 */
import '../style.css';
import '../combatsample/style.css';
import './style.css';
import { CONTENT as c } from '../core/content';
import { newRun, startEvent, step } from '../core/engine';
import { Rng } from '../core/rng';
import type { Ctx } from '../core/rules';
import type { EventDef, RunState } from '../core/types';
import { mountGame } from '../ui/game';

const app = document.getElementById('app') as HTMLElement;
const SHADES = c.events.filter((e) => e.kind === 'shade');
const ANY = 'any';
type Key = 'area' | 'shade' | 'who' | 'hero';
const AREAS = c.locations.filter((l) => SHADES.some((e) => e.area === l.id));
const WHO: [string, string][] = [
  [ANY, 'おまかせ'],
  ['echo', '感染者'],
  ['person', 'ふつうの人'],
  ['looter', '略奪者'],
  ['guard', '自警団'],
  ['scared', '怯えた生存者'],
];
const pick: Record<Key, string> = { area: ANY, shade: ANY, who: ANY, hero: 'aoi' };
const rng = new Rng(Date.now() % 1_000_000);
let last = '';
let ctl: AbortController | null = null;

/** 選んだ場所と影に合うもの */
const inPick = (): EventDef[] => SHADES.filter((e) => (pick.area === ANY || e.area === pick.area) && (pick.shade === ANY || e.id === pick.shade));
const can = (e: EventDef, who: string): boolean => who === ANY || !!e.hiddenStateRoll?.table.some((t) => t.value === who);

function meet(): RunState {
  // おまかせの時は、選んだ正体がある影から選ぶ（続けて同じ影は出さない）
  const all = inPick().filter((e) => can(e, pick.who));
  const pool = all.length > 1 ? all.filter((e) => e.id !== last) : all;
  const ev = pool[rng.int(0, pool.length - 1)] ?? SHADES[0];
  if (!ev) throw new Error('影のデータがない');
  last = ev.id;
  const hero = c.characters.find((x) => x.id === pick.hero);
  let s = step(newRun(c, pick.hero, hero?.traitSets[0]?.id ?? '', rng.int(1, 90000)), { type: 'begin' }, c);
  while (s.phase === 'notice') s = step(s, { type: 'ackNotice' }, c);
  s.locationId = ev.area;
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
        const off = key === 'who' && !inPick().some((e) => can(e, v));
        return `<label><input type="radio" name="${key}" value="${v}"${pick[key] === v ? ' checked' : ''}${off ? ' disabled' : ''}><span>${label}</span></label>`;
      })
      .join('')}</fieldset>`;
  app.innerHTML = `<main class="cs-menu ss-menu"><h1>「影」の見本</h1><p>街のどこかで、だれか分からない人影に出会います。</p>
    <button type="button" class="cs-go">影に出会う ▶</button>
    ${group('area', '場所', [[ANY, 'おまかせ'], ...AREAS.map((l): [string, string] => [l.id, l.name.replace(/（.*/, '')])])}
    ${pick.area === ANY ? '' : group('shade', '影', [[ANY, 'おまかせ'], ...SHADES.filter((e) => e.area === pick.area).map((e): [string, string] => [e.id, e.title])])}
    ${group('who', '正体', WHO)}<p class="ss-note">「おまかせ」は、ゲームと同じ割合で決まります。略奪者・自警団・怯えた生存者は、一部の影にだけ出ます。</p>
    ${group('hero', '主人公', c.characters.map((x): [string, string] => [x.id, x.name]))}</main>`;
  app.querySelectorAll('input').forEach((x) =>
    x.addEventListener('change', () => {
      pick[x.name as Key] = x.value;
      if (x.name !== 'shade' && x.name !== 'area') return;
      if (x.name === 'area') pick.shade = ANY;
      if (!inPick().some((e) => can(e, pick.who))) pick.who = ANY;
      const y = window.scrollY;
      menu();
      window.scrollTo(0, y);
      app.querySelector<HTMLInputElement>(`input[name="${x.name}"]:checked`)?.focus({ preventScroll: true });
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
