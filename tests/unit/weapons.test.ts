import { describe, expect, it } from 'vitest';
import { actionAp, apMax, canReserve, startCombat, weaponRange, weaponWeightText } from '../../src/core/combat';
import { byId, CONTENT } from '../../src/core/content';
import { newRun, step } from '../../src/core/engine';
import { Rng } from '../../src/core/rng';
import type { Ctx } from '../../src/core/rules';
import type { CombatAction, RunState } from '../../src/core/types';

const c = CONTENT;

/** 武器を持たせて戦闘に入る（ch・set でAPの違うキャラを選ぶ） */
function fight(weaponId: string | null, ch = 'aoi', set = 'aoi_b', enemies = ['EN01']): RunState {
  let s = newRun(c, ch, set, 7);
  s = step(s, { type: 'begin' }, c);
  s = step(s, { type: 'ackNotice' }, c);
  s.locationId = 'residential';
  if (weaponId) {
    const def = byId(c.items, weaponId);
    s.equipment.weapon = { itemId: weaponId, qty: 1, ...(def.durability !== undefined ? { durability: def.durability } : {}) };
  } else s.equipment.weapon = null;
  const ctx: Ctx = { s, c, rng: Rng.fromState(s.rng), changes: [] };
  startCombat(ctx, { enemies, start: 'first' });
  s.rng = ctx.rng.toState();
  s.phase = 'combat';
  return s;
}

/** 予約を順に積めるか（全部積めたら true） */
function fits(s: RunState, actions: CombatAction[]): boolean {
  const q: CombatAction[] = [];
  for (const a of actions) {
    if (!canReserve(s, c, q, a).ok) return false;
    q.push(a);
  }
  return true;
}

describe('武器の重さでAPが変わる（P4）', () => {
  it('すべての武器に重さがある', () => {
    for (const it of c.items.filter((x) => x.category === 'weapon')) expect(['light', 'normal', 'heavy']).toContain(it.weapon?.weight);
  });

  it('攻撃のAP：軽い3・ふつう4・重い5、素手は軽い。強攻撃は+2', () => {
    const ap = (w: string | null): [number, number] => {
      const s = fight(w);
      return [actionAp(s, c, 'attack'), actionAp(s, c, 'strong')];
    };
    expect(ap('w_kitchen_knife')).toEqual([3, 5]);
    expect(ap('w_wrench')).toEqual([3, 5]);
    expect(ap('w_nail_bat')).toEqual([4, 6]);
    expect(ap('w_sturdy_tool')).toEqual([4, 6]);
    expect(ap('w_pipe_spear')).toEqual([4, 6]);
    expect(ap('w_shovel')).toEqual([5, 7]);
    expect(ap('w_iron_pipe')).toEqual([5, 7]);
    expect(ap(null)).toEqual([3, 5]);
  });

  it('ほかの行動のAPは武器で変わらない', () => {
    const s = fight('w_iron_pipe');
    expect(actionAp(s, c, 'guard')).toBe(6);
    expect(actionAp(s, c, 'push')).toBe(6);
    expect(actionAp(s, c, 'aim')).toBe(2);
  });

  it('軽い武器は10APで3回攻撃できる。重い武器は2回まで', () => {
    const light = fight('w_kitchen_knife');
    const t = light.combat!.enemies[0]!.uid;
    expect(apMax(light, c)).toBe(10);
    expect(fits(light, [1, 2, 3].map(() => ({ action: 'attack', target: t })))).toBe(true);
    const heavy = fight('w_iron_pipe');
    const u = heavy.combat!.enemies[0]!.uid;
    expect(fits(heavy, [1, 2].map(() => ({ action: 'attack', target: u })))).toBe(true);
    expect(fits(heavy, [1, 2, 3].map(() => ({ action: 'attack', target: u })))).toBe(false);
  });

  it('重い武器：「狙う＋強攻撃」は組めるが、10APでは「構える＋攻撃」は組めない', () => {
    const s = fight('w_iron_pipe');
    const t = s.combat!.enemies[0]!.uid;
    expect(fits(s, [{ action: 'aim' }, { action: 'strong', target: t }])).toBe(true);
    expect(fits(s, [{ action: 'guard' }, { action: 'attack', target: t }])).toBe(false);
    // 葵［山で鍛えた体］（11AP）なら組める
    const aoi = fight('w_iron_pipe', 'aoi', 'aoi_a');
    expect(apMax(aoi, c)).toBe(11);
    expect(fits(aoi, [{ action: 'guard' }, { action: 'attack', target: aoi.combat!.enemies[0]!.uid }])).toBe(true);
  });

  it('守り（構える・突き飛ばす）と強攻撃は、APが足りても同じターンに組めない（C39）', () => {
    // 軽い武器の強攻撃は5AP。葵（11AP）なら6＋5で数は足りる
    const s = fight('w_kitchen_knife', 'aoi', 'aoi_a');
    const t = s.combat!.enemies[0]!.uid;
    expect(fits(s, [{ action: 'guard' }, { action: 'strong', target: t }])).toBe(false);
    expect(fits(s, [{ action: 'strong', target: t }, { action: 'guard' }])).toBe(false);
    expect(fits(s, [{ action: 'push', target: t }, { action: 'strong', target: t }])).toBe(false);
    expect(fits(s, [{ action: 'strong', target: t }, { action: 'push', target: t }])).toBe(false);
    expect(fits(s, [{ action: 'guard' }, { action: 'attack', target: t }])).toBe(true);
    expect(fits(s, [{ action: 'strong', target: t }, { action: 'strong', target: t }])).toBe(true);
  });

  it('ダメージの幅：武器のサイコロ＋筋力。重い武器の強攻撃は、筋力が低くても、帰宅者を一撃で倒せることがある', () => {
    const s = fight('w_iron_pipe', 'miho', 'miho_b');
    expect(weaponRange(s, c, false)).toEqual([5, 16]);
    expect(weaponRange(s, c, true)).toEqual([9, 28]);
    expect(weaponRange(s, c, true)[1]).toBeGreaterThanOrEqual(byId(c.enemies, 'EN01').hp);
    // 筋力8で+1、6なら上乗せなし
    expect(weaponRange(fight('w_kitchen_knife', 'takuya', 'takuya_a'), c, false)).toEqual([3, 9]);
    expect(weaponRange(fight(null), c, false)).toEqual([1, 4]);
  });

  it('軽い武器は静かで、重い武器はうるさい', () => {
    const noiseAfter = (w: string, actions: (t: number) => CombatAction[]): number => {
      const s = fight(w);
      const t = step(s, { type: 'combatExecute', actions: actions(s.combat!.enemies[0]!.uid) }, c);
      return t.combat!.noise;
    };
    expect(noiseAfter('w_kitchen_knife', (t) => [1, 2, 3].map(() => ({ action: 'attack', target: t })))).toBe(0);
    expect(noiseAfter('w_iron_pipe', (t) => [{ action: 'attack', target: t }])).toBeGreaterThan(0);
  });

  it('表示：重さとAPの説明', () => {
    expect(weaponWeightText(byId(c.items, 'w_iron_pipe').weapon!)).toBe('重い・ダメージ5〜16・攻撃5AP／強攻撃7AP');
    expect(weaponWeightText(byId(c.items, 'w_wrench').weapon!)).toBe('軽い・ダメージ2〜7・攻撃3AP／強攻撃5AP');
  });
});
