/** 拠点の襲撃（GDD C96、docs/raid-plan.md） */
import { describe, expect, it } from 'vitest';
import { CONTENT as c } from '../../src/core/content';
import { applyEffect, REST_MINUTES, startEvent, step, visibleChoices } from '../../src/core/engine';
import { checkTarget, forcedRaid, hpHalf, raidChance, raidEvents, raidFight, raidWeights, restDanger, sleepsAtNight } from '../../src/core/raid';
import { Rng } from '../../src/core/rng';
import { type Ctx, maxHp } from '../../src/core/rules';
import { parseSave, wrapRun } from '../../src/core/save';
import { fillMate, nodeText, shownPages } from '../../src/core/story';
import type { CompanionState, EventDef, RunState } from '../../src/core/types';
import { foundRun } from './fixtures';

const RAIDS = c.events.filter((e) => e.kind === 'raid');
const ev = (id: string): EventDef => c.events.find((e) => e.id === id)!;
const ctx = (s: RunState, seed = 1): Ctx => ({ s, c, rng: new Rng(seed), changes: [] });
/** 夜の拠点。絶望値と崩壊の数を決められる */
const hub = (o: { seed?: number; despair?: number; changes?: number; barricade?: number; hour?: number } = {}): RunState => {
  let s = step(foundRun(c, 'aoi', 'aoi_a', o.seed ?? 1), { type: 'begin' }, c);
  while (s.phase === 'notice') s = step(s, { type: 'ackNotice' }, c);
  s.clock = (o.hour ?? 21) * 60;
  s.despair = o.despair ?? 0;
  s.worldChanges = ['WC01', 'WC02', 'WC04', 'WC07', 'WC11'].slice(0, o.changes ?? 0);
  s.base.barricade = o.barricade ?? 0;
  return s;
};
const lost = (id: string, bittenAt: number): CompanionState => ({ id, status: 'lost', trust: 50, fear: 0, warned: false, talked: false, spoken: [], shortCount: 0, bittenAt, uses: 0, callerDone: false });
/** 住宅街から拠点へ戻る */
const goHome = (s: RunState): RunState => step({ ...structuredClone(s), phase: 'area', locationId: 'residential' }, { type: 'travel', to: 'base' }, c);

describe('襲撃の確率', () => {
  it('絶望値の段階＋崩壊1つ5%−バリケード1段階10%。上限は、戻った時30%・昼に休む40%・夜に休む50%', () => {
    const at = (despair: number, changes = 0, barricade = 0): number[] => {
      const s = hub({ despair, changes, barricade });
      return [raidChance(s, c, 'back'), raidChance(s, c, 'day'), raidChance(s, c, 'night')];
    };
    expect([0, 25, 50, 75].map((d) => at(d))).toEqual([[0, 5, 10], [5, 10, 20], [10, 15, 30], [15, 20, 40]]);
    expect(at(0, 2)).toEqual([10, 15, 20]);
    expect(at(60, 2, 1)).toEqual([10, 15, 30]);
    expect(at(24, 1, 3)).toEqual([0, 0, 0]);
    expect(at(99, 5)).toEqual([30, 40, 50]);
  });

  it('一度起きたら、次の1日は起きない。必ず起きる襲撃も、同じ', () => {
    const s = hub({ despair: 99, changes: 5 });
    s.base.lastRaid = s.clock - 1439;
    s.base.followed = 'told';
    expect(raidChance(s, c, 'night')).toBe(0);
    expect(forcedRaid(s, c, 'rest')).toBeNull();
    s.base.lastRaid--;
    expect(raidChance(s, c, 'night')).toBe(50);
    expect(forcedRaid(s, c, 'rest')?.cause).toBe('followed');
  });

  it('昼に休んでも起きる。まん中の時刻が夜なら、夜の確率になる', () => {
    expect([8, 12, 15, 17, 21, 1, 3].map((hour) => sleepsAtNight(hub({ hour }), REST_MINUTES))).toEqual([false, false, false, true, true, true, false]);
    const count = (hour: number): number => {
      let n = 0;
      for (let seed = 1; seed <= 200; seed++) if (step(hub({ seed, despair: 80, hour }), { type: 'rest' }, c).phase === 'event') n++;
      return n;
    };
    const [day, night] = [count(9), count(21)];
    // 昼20%・夜40%
    expect(day).toBeGreaterThan(25);
    expect(day).toBeLessThan(57);
    expect(night).toBeGreaterThan(60);
    expect(night).toBeLessThan(100);
  });

  it('休む前に「休む時の危なさ」と理由を出す', () => {
    expect(restDanger(hub({ hour: 9 }), c, REST_MINUTES)).toEqual({ level: '低い', reasons: [] });
    expect(restDanger(hub({ hour: 9, despair: 50 }), c, REST_MINUTES)).toEqual({ level: '高い', reasons: ['絶望値50'] });
    expect(restDanger(hub(), c, REST_MINUTES)).toEqual({ level: '低い', reasons: ['夜'] });
    expect(restDanger(hub({ despair: 40, changes: 1 }), c, REST_MINUTES)).toEqual({ level: '高い', reasons: ['夜', '絶望値40', '崩壊1つ'] });
    expect(restDanger(hub({ despair: 80, changes: 2, barricade: 1 }), c, REST_MINUTES)).toEqual({ level: 'とても高い', reasons: ['夜', '絶望値80', '崩壊2つ', '補強1段階'] });
    const s = hub();
    s.base.followed = 'told';
    expect(restDanger(s, c, REST_MINUTES).level).toBe('とても高い');
  });

  it('「警察機能の崩壊」のあとは、略奪者が増える', () => {
    const s = hub();
    expect(raidWeights(s, c)).toEqual({ echo: 50, human: 30, owner: 20, caller: 0 });
    s.worldChanges = ['WC08'];
    expect(raidWeights(s, c).human).toBe(50);
  });
});

describe('襲撃の起こり方', () => {
  it('戻った時と、休んだ時に、場面から始まる。休みの回復は、そのまま', () => {
    let back = 0;
    let night = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const s = goHome(hub({ seed, despair: 80, changes: 2 }));
      if (s.phase === 'event') {
        back++;
        expect(ev(s.event!.eventId).raid?.when).toBe('back');
      }
      const tired = hub({ seed, despair: 80, changes: 2 });
      tired.player.hp = 5;
      const r = step(tired, { type: 'rest' }, c);
      expect(r.player.hp).toBeGreaterThanOrEqual(15);
      if (r.phase !== 'event') continue;
      night++;
      expect(ev(r.event!.eventId).raid?.when).toBe('rest');
      expect(r.lastResult?.text).toBe(c.text.safehouse.rest.raided);
      expect(r.base.lastRaid).toBe(r.clock);
    }
    expect(back).toBeGreaterThan(5);
    expect(night).toBeGreaterThan(12);
  });

  it('体力が半分以下で戻った時は、戦いにならない形だけ', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 80; seed++) {
      const s = hub({ seed, despair: 80, changes: 4 });
      s.base.lastRaid = s.clock - 2000;
      s.player.hp = Math.floor(maxHp(s, c) / 2);
      expect(hpHalf(s, c)).toBe(true);
      const r = goHome(s);
      if (r.phase !== 'event') continue;
      seen.add(r.event!.eventId);
      expect(r.event!.hidden['here']).toBe('gone');
      const [only, ...rest] = visibleChoices(r, c);
      expect(rest).toEqual([]);
      const after = step(r, { type: 'choose', choiceId: only!.id }, c);
      expect(after.combat).toBeNull();
    }
    expect([...seen].sort()).toEqual(['ev_raid_guest', 'ev_raid_pantry']);
  });

  it('3つ目の崩壊のあと、まだ襲われていなければ、戻った時に必ず起きる。1周に1回だけ', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const s = hub({ seed, changes: 3, barricade: 3 });
      expect(raidChance(s, c, 'back')).toBe(0);
      const r = goHome(s);
      expect(r.phase).toBe('event');
      expect(['echo', 'human']).toContain(ev(r.event!.eventId).raid?.who);
      expect(r.base.forcedRaid).toBe(true);
      const later = { ...structuredClone(r), phase: 'area' as const, event: null, clock: r.clock + 3000 };
      expect(forcedRaid(later, c, 'back')).toBeNull();
    }
    expect(forcedRaid(hub({ changes: 2 }), c, 'back')).toBeNull();
  });

  it('略奪者から逃げると、あとをつけられる。知らせが出て、次に戻った時に必ず来る', () => {
    const s = { ...hub(), phase: 'area' as const, locationId: 'station' };
    startEvent(ctx(s), ev('ev_hu_looters'));
    let r: RunState | null = null;
    for (let seed = 1; !r; seed++) {
      const x = step({ ...structuredClone(s), rng: new Rng(seed).toState() }, { type: 'choose', choiceId: 'run' }, c);
      if (!x.combat) r = step(x, { type: 'continue' }, c);
    }
    expect(r.lastResult?.text).toContain(c.raid.text.followed);
    expect(r.base.followed).toBe('told');
    const home = goHome(r);
    expect(home.event?.eventId).toBe('ev_raid_pantry');
    expect(home.base.followed).toBeUndefined();
    expect(shownPages(home, c, ev('ev_raid_pantry').nodes['start']!.pages!)[0]!.text).toContain('誰かが後ろを歩いていた');
  });

  it('戦って逃げた時も、つけられる。もう必ず起きる襲撃があった周では、つけられない', () => {
    for (const forced of [false, true]) {
      const s = { ...hub(), phase: 'area' as const, locationId: 'station' };
      if (forced) s.base.forcedRaid = true;
      startEvent(ctx(s), ev('ev_hu_looters'));
      let r = step(step(s, { type: 'choose', choiceId: 'fight' }, c), { type: 'continue' }, c);
      r.combat!.over = 'fled';
      r = step(r, { type: 'continue' }, c);
      expect(r.base.followed).toBe(forced ? undefined : 'told');
    }
  });

  it('去った仲間は、しばらくしてから拠点へ来る。名前を呼べれば、遺品を残して去る', () => {
    for (const def of c.companions) {
      const s = hub();
      s.companions = [lost(def.id, s.clock - 60)];
      s.decoded.push(def.callerEnemyId);
      expect(forcedRaid(s, c, 'back')).toBeNull();
      s.companions[0]!.bittenAt = s.clock - c.raid.callerMinutes;
      const r = goHome(s);
      expect(r.event?.eventId).toBe('ev_raid_caller');
      expect(r.event?.hidden['mate']).toBe(def.id);
      const pages = shownPages(r, c, ev('ev_raid_caller').nodes['start']!.pages!);
      expect(pages.map((p) => p.text).join('\n')).toContain(def.name);
      expect([...pages.map((p) => p.text), nodeText(r, c)].join('')).not.toMatch(/\{/);
      for (const p of pages) expect(p.text.split('\n').reduce((n, l) => n + Math.ceil(l.length / 19), 0), p.text).toBeLessThanOrEqual(4);
      let done: RunState | null = null;
      // 声がつまると、その仲間との戦いになる
      let fought = false;
      for (let seed = 1; !done || !fought; seed++) {
        const x = step({ ...structuredClone(r), rng: new Rng(seed).toState() }, { type: 'choose', choiceId: 'name' }, c);
        if (x.combat) fought = true;
        if (x.combat) expect(x.combat.enemies[0]!.enemyId).toBe(def.callerEnemyId);
        else done = x;
      }
      expect(done.event?.result?.text).not.toMatch(/\{/);
      expect(done.companions[0]!.callerDone).toBe(true);
      expect(done.inventory.some((e) => e.itemId === def.keepsakeItemId)).toBe(true);
      expect(nodeText(step(done, { type: 'continue' }, c), c)).toContain(c.items.find((x) => x.id === def.keepsakeItemId)!.name);
    }
  });

  it('持ち主は1人だけ。夜を戦わずに終えた時だけ、あとで「居間の客」が起きうる', () => {
    const owners = (s: RunState): string[] => [...raidEvents(s, c, 'back'), ...raidEvents(s, c, 'rest')].filter((e) => e.raid?.who === 'owner').map((e) => e.id).sort();
    const s = hub();
    expect(owners(s)).toEqual(['ev_raid_bed', 'ev_raid_guest', 'ev_raid_key']);
    startEvent(ctx(s), ev('ev_raid_key'));
    expect(owners(s)).toEqual(['ev_raid_guest']);
    applyEffect(ctx(s), { type: 'combat', enemies: ['EN01'], start: 'normal' });
    expect(owners(s)).toEqual([]);
    for (const id of ['ev_raid_guest', 'ev_raid_bed']) {
      const x = hub();
      startEvent(ctx(x), ev(id));
      expect(owners(x)).toEqual([]);
    }
  });
});

describe('襲撃の場面', () => {
  it('11の場面があり、戦いは「拠点の襲撃」として始まる', () => {
    expect(RAIDS.map((e) => e.raid!.who).sort()).toEqual(['caller', 'echo', 'echo', 'echo', 'echo', 'echo', 'human', 'human', 'owner', 'owner', 'owner']);
    const s = hub();
    startEvent(ctx(s), ev('ev_raid_key'));
    const r = step(s, { type: 'choose', choiceId: 'fight' }, c);
    expect(r.combat).toMatchObject({ raid: true, indoor: true });
  });

  it('解読で−3、バリケード1段階で−1。ほかの出来事の目標値は変わらない', () => {
    const s = hub();
    startEvent(ctx(s), ev('ev_raid_key'));
    const quiet = ev('ev_raid_key').nodes['start']!.choices.find((x) => x.id === 'quiet')!;
    expect(checkTarget(s, c, quiet)).toBe(11);
    s.base.barricade = 2;
    expect(checkTarget(s, c, quiet)).toBe(9);
    s.decoded.push('EN01');
    expect(checkTarget(s, c, quiet)).toBe(6);
    expect(visibleChoices(s, c).map((x) => x.id)).toEqual(['quiet', 'push', 'welcome', 'fight']);
    s.base.barricade = 3;
    expect(visibleChoices(s, c).map((x) => x.id)).toContain('block');
    startEvent(ctx(s), ev('ev_hu_looters'));
    const run = ev('ev_hu_looters').nodes['start']!.choices.find((x) => x.id === 'run')!;
    expect(checkTarget(s, c, run)).toBe(run.check!.difficulty);
  });

  it('バリケード1段階で敵が1体減り、2段階で先に動ける。「群れの大移動」のあとは、感染者が1体増える', () => {
    const s = hub();
    startEvent(ctx(s), ev('ev_raid_train'));
    const two = ['EN02', 'EN02'];
    const at = (b: number, start: 'normal' | 'ambush'): unknown => {
      s.base.barricade = b;
      const f = raidFight(s, c, two, start);
      return [f.enemies.length, f.start];
    };
    expect([at(0, 'normal'), at(1, 'normal'), at(2, 'normal'), at(2, 'ambush')]).toEqual([[2, 'normal'], [1, 'normal'], [1, 'first'], [1, 'normal']]);
    s.base.barricade = 0;
    s.worldChanges = ['WC10'];
    expect(raidFight(s, c, two, 'normal').enemies).toHaveLength(3);
    startEvent(ctx(s), ev('ev_raid_eaves'));
    expect(raidFight(s, c, ['HU01', 'HU01'], 'normal').enemies).toHaveLength(2);
  });

  it('外で待つのに失敗すると、物置の物が1つなくなる。空なら、なくならない', () => {
    const s = hub();
    const x = ctx(s);
    applyEffect(x, { type: 'loseStored' });
    expect(x.changes).toEqual([]);
    s.base.storage = [{ itemId: 'w_crowbar', qty: 1 }, { itemId: 'i_painkiller', qty: 1 }].filter((e) => c.items.some((i) => i.id === e.itemId));
    const before = s.base.storage.length;
    applyEffect(x, { type: 'loseStored' });
    expect(s.base.storage).toHaveLength(before - 1);
    expect(x.changes[0]).toMatch(/^物置の.+がなくなった$/);
  });

  it('略奪者から逃げても、仲間は噛まれない（物置の物がなくなる）。感染者から逃げると、噛まれる', () => {
    for (const [id, bitten] of [['ev_raid_eaves', false], ['ev_raid_key', true]] as const) {
      let s = hub();
      s.companions = [{ ...lost('gen', 0), status: 'with', bittenAt: null }];
      s.base.storage = [{ itemId: 'w_crowbar', qty: 1 }];
      startEvent(ctx(s), ev(id));
      applyEffect(ctx(s), { type: 'combat', enemies: [id === 'ev_raid_key' ? 'EN01' : 'HU01'], start: 'normal' });
      s.phase = 'combat';
      s.combat!.over = 'fled';
      s = step(s, { type: 'continue' }, c);
      expect(s.companions[0]!.status).toBe(bitten ? 'bitten' : 'with');
      expect(s.base.storage).toHaveLength(bitten ? 1 : 0);
    }
  });

  it('途中でセーブしても続けられる。襲撃の記録がない前の版のセーブも読める', () => {
    const s = goHome(hub({ changes: 3 }));
    expect(s.phase).toBe('event');
    const r = parseSave(JSON.parse(JSON.stringify(wrapRun(s))), c);
    expect(r.ok && r.save.run.event).toEqual(s.event);
    const old = JSON.parse(JSON.stringify(wrapRun(hub({ despair: 60 }))));
    old.run.base = { used: [], barricade: 1, storage: [], raided: true };
    const o = parseSave(old, c);
    expect(o.ok && raidChance(o.save.run, c, 'night')).toBe(20);
  });

  it('ほかの場面の文には、手を入れない', () => {
    const s = hub();
    expect(fillMate(s, c, '{me}は{mate}を見た。')).toBe('{me}は{mate}を見た。');
  });
});
