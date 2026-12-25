import { describe, expect, it } from 'vitest';
import { CONTENT as c } from '../../src/core/content';
import { newRun, step } from '../../src/core/engine';
import { easyFinds, rollFinds, whereToFind } from '../../src/core/finds';
import { startCombat } from '../../src/core/combat';
import { Rng } from '../../src/core/rng';
import type { RunState } from '../../src/core/types';

const AREAS = c.locations.filter((l) => l.kind === 'area');

function at(area: string, seed = 1): RunState {
  const s = newRun(c, 'aoi', 'aoi_a', seed);
  Object.assign(s, { phase: 'area', locationId: area, notices: [] });
  // 活路の「発生の場面」と前ぶれが混ざらないようにする
  for (const q of s.quests) delete q.lead;
  return s;
}

/** 出来事・戦いを片づけて、探索の画面へ戻す */
function settle(s: RunState, over: 'win' | 'fled' = 'win'): RunState {
  let x = s;
  for (let i = 0; i < 20 && x.phase !== 'area'; i++) {
    if (x.phase === 'notice') x = step(x, { type: 'ackNotice' }, c);
    else if (x.phase === 'combat') {
      x = structuredClone(x);
      x.combat!.over = over;
      x = step(x, { type: 'continue' }, c);
    } else break;
  }
  return x;
}

describe('探索で見つかる物（GDD C83）', () => {
  it('8か所とも表の合計は100。約70%で見つかり、出る割合は表のとおり', () => {
    expect(AREAS).toHaveLength(8);
    for (const l of AREAS) {
      const pool = c.lootPools.find((p) => p.id === l.lootPool)!;
      expect(pool.entries.reduce((n, e) => n + e.weight, 0), l.id).toBe(100);
      const s = at(l.id);
      const got: Record<string, number> = {};
      let found = 0;
      const N = 6000;
      for (let i = 0; i < N; i++) {
        s.seed = i;
        const f = rollFinds(s, c, l.id, 1 + (i % 4));
        if (f.length) found++;
        for (const x of f) got[x.id] = (got[x.id] ?? 0) + x.qty;
      }
      expect(Math.abs(found / N - 0.7), l.id).toBeLessThan(0.03);
      for (const e of pool.entries) expect(Math.abs((got[e.id] ?? 0) / found - e.weight / 100), `${l.id} ${e.id}`).toBeLessThan(0.03);
    }
  });

  it('シードと、その場所での探索の回数だけで決まる。ゲームの乱数は使わない', () => {
    const s = at('hospital', 77);
    const before = JSON.stringify(s);
    const list = [1, 2, 3, 4, 5, 6].map((n) => rollFinds(s, c, 'hospital', n));
    expect(JSON.stringify(s)).toBe(before);
    s.rng.state = 12345;
    s.clock += 600;
    s.despair = 60;
    expect([1, 2, 3, 4, 5, 6].map((n) => rollFinds(s, c, 'hospital', n))).toEqual(list);
    // 回数がちがえば、中身もちがう
    expect(new Set(list.map((x) => JSON.stringify(x))).size).toBeGreaterThan(1);
  });

  it('危険度4からは2つ見つかる。断水で水が、燃料の枯渇で燃料が半分になる', () => {
    const s = at('hospital');
    const count = (area: string, id?: string): number => {
      let n = 0;
      for (let i = 0; i < 4000; i++) {
        s.seed = i;
        for (const x of rollFinds(s, c, area, 1)) if (!id || x.id === id) n += x.qty;
      }
      return n;
    };
    const one = count('hospital');
    const up = c.worldChanges.find((w) => w.effects.riskUpAll)!;
    s.worldChanges = [up.id];
    expect(count('hospital')).toBe(one * 2);
    const half = (area: string, id: string, change: string): void => {
      s.worldChanges = [];
      const base = count(area, id);
      s.worldChanges = [change];
      expect(count(area, id) / base, id).toBeGreaterThan(0.4);
      expect(count(area, id) / base, id).toBeLessThan(0.65);
    };
    half('shopping', 'water', c.worldChanges.find((w) => w.effects.lootWaterHalf)!.id);
    half('industrial', 'fuel', c.worldChanges.find((w) => w.effects.lootScarce?.includes('fuel'))!.id);
  });

  it('出来事や戦いが起きた時は、片づいたあとに1回だけ拾う。逃げた時は文が変わる', () => {
    let fights = 0;
    for (let seed = 1; seed <= 400 && fights < 20; seed++) {
      const s = at('hospital', seed);
      const finds = rollFinds(s, c, 'hospital', 1);
      const x = step(s, { type: 'explore' }, c);
      if (x.phase !== 'event' || !finds.length) continue;
      // 起きた出来事を、戦いに置きかえる
      x.event = null;
      x.phase = 'combat';
      startCombat({ s: x, c, rng: new Rng(seed), changes: [] }, { enemies: ['EN01'], start: 'first' });
      fights++;
      expect(x.pendingFinds?.finds).toEqual(finds);
      const sum = (r: RunState): number => finds.reduce((n, f) => n + (f.kind === 'item' ? r.inventory.filter((e) => e.itemId === f.id).reduce((m, e) => m + e.qty, 0) : (r.materials[f.id] ?? 0)), 0);
      const total = finds.reduce((n, f) => n + f.qty, 0);
      const over = fights % 2 ? 'win' : 'fled';
      const y = settle(x, over);
      if (y.phase !== 'area' || y.player.pendingLevelUps > 0) continue;
      expect(sum(y) - sum(s)).toBe(total);
      expect(y.pendingFinds).toBeUndefined();
      expect(y.lastResult?.text).toContain(over === 'win' ? c.text.explore.after : c.text.explore.fled);
    }
    expect(fights).toBeGreaterThan(10);
  });

  it('かばん・素材袋がいっぱいなら、持ちきれないことを知らせる', () => {
    let items = 0;
    let mats = 0;
    for (let seed = 1; seed <= 600; seed++) {
      const s = at('hospital', seed);
      const f = rollFinds(s, c, 'hospital', 1)[0];
      if (!f) continue;
      s.inventory = Array.from({ length: 8 }, () => ({ itemId: 'w_iron_pipe', qty: 1 }));
      for (const m of c.materials) s.materials[m.id] = m.stackLimit;
      const x = settle(step(s, { type: 'explore' }, c));
      if (x.phase !== 'area' || x.player.pendingLevelUps > 0) continue;
      expect(x.lastResult?.text).toContain(c.text.explore.full);
      if (f.kind === 'item') items++;
      else mats++;
    }
    expect(items).toBeGreaterThan(3);
    expect(mats).toBeGreaterThan(3);
  });

  it('地図の「見つかりやすい物」は3つ、素材の「見つかりやすい場所」は表と合う', () => {
    const s = at('hospital');
    expect(easyFinds(s, c, 'hospital')).toEqual(['薬品', '布', '簡易包帯']);
    expect(whereToFind(s, c, 'wood')).toEqual(['河川・郊外', '学校地区']);
    for (const m of c.materials) expect(whereToFind(s, c, m.id).length, m.name).toBeGreaterThan(0);
  });
});
