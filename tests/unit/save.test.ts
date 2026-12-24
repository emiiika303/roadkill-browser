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
});
