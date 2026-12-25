import { describe, expect, it } from 'vitest';
import { CONTENT as c } from '../../src/core/content';
import { step } from '../../src/core/engine';
import { parseSave, wrapRun } from '../../src/core/save';
import { foundRun } from './fixtures';

const roundTrip = (v: unknown): unknown => JSON.parse(JSON.stringify(v));

describe('保存と読み込み（T12・GDD 16.3）', () => {
  it('書き出したランを読み込むと、同じ状態に戻る。続きも同じ結果になる', () => {
    let s = foundRun(c, 'takuya', 'takuya_a', 99);
    s = step(s, { type: 'begin' }, c);
    s = step(s, { type: 'ackNotice' }, c);
    const r = parseSave(roundTrip(wrapRun(s)), c);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.save.run).toEqual(s);
    const a = step(s, { type: 'travel', to: 'residential' }, c);
    const b = step(r.save.run, { type: 'travel', to: 'residential' }, c);
    expect(b).toEqual(a);
  });

  it('版が違う・形が壊れている・知らないidがあるデータは読み込まない', () => {
    const s = foundRun(c, 'aoi', 'aoi_a', 1);
    const good = roundTrip(wrapRun(s)) as Record<string, unknown>;
    expect(parseSave(null, c).ok).toBe(false);
    expect(parseSave({ ...good, kind: 'other' }, c).ok).toBe(false);
    expect(parseSave({ ...good, contentVersion: 1 }, c).ok).toBe(false);
    expect(parseSave({ ...good, rngVersion: 99 }, c).ok).toBe(false);
    const run = good['run'] as Record<string, unknown>;
    expect(parseSave({ ...good, run: { ...run, quests: [] } }, c).ok).toBe(false);
    expect(parseSave({ ...good, run: { ...run, inventory: [{ itemId: 'no_such_item', qty: 1 }] } }, c).ok).toBe(false);
    expect(parseSave({ ...good, run: { ...run, locationId: 'moon' } }, c).ok).toBe(false);
    expect(parseSave({ ...good, run: { ...run, phase: 'flying' } }, c).ok).toBe(false);
  });

  it('前の版（形5）のセーブ：かばんと物置の食料・水を、上限を超えても素材に移す。空腹の時計は消える', () => {
    const s = foundRun(c, 'miho', 'miho_a', 5);
    const { dishes: _, ...stats } = s.stats;
    const run = {
      ...s,
      contentVersion: 5,
      nextWaterAt: 900,
      nextFoodAt: 1200,
      inventory: [{ itemId: 'c_water', qty: 3 }, { itemId: 'm_bandage', qty: 1 }, { itemId: 'c_food', qty: 3 }, { itemId: 'c_food', qty: 2 }],
      materials: { cloth: 2, food: 1 },
      base: { ...s.base, storage: [{ itemId: 'c_food', qty: 3 }, { itemId: 'w_shovel', qty: 1, durability: 5 }] },
      knownRecipes: s.knownRecipes.filter((id) => !['r_onigiri', 'r_tea', 'r_zosui', 'r_bento'].includes(id)),
      stats: { ...stats, food: 2, water: 3, hungry: 0, thirsty: 1 },
    };
    const r = parseSave(roundTrip({ ...wrapRun(s), schemaVersion: 5, contentVersion: 5, run }), c);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const got = r.save.run;
    expect(got.inventory).toEqual([{ itemId: 'm_bandage', qty: 1 }]);
    expect(got.base.storage).toEqual([{ itemId: 'w_shovel', qty: 1, durability: 5 }]);
    expect(got.materials).toEqual({ cloth: 2, food: 9, water: 3 });
    expect(got.knownRecipes).toEqual(expect.arrayContaining(['r_onigiri', 'r_tea', 'r_zosui', 'r_bento']));
    expect(got.stats).toEqual(stats);
    expect(got).not.toHaveProperty('nextFoodAt');
    // 上限より多い分は、拾っても減らない
    const next = step(step({ ...got, phase: 'hub' }, { type: 'craft', recipeId: 'r_onigiri' }, c), { type: 'dropMaterial', materialId: 'cloth' }, c);
    expect(next.materials['food']).toBe(8);
  });
});
