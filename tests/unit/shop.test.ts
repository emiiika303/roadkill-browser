import { describe, expect, it } from 'vitest';
import { CONTENT } from '../../src/core/content';
import { step } from '../../src/core/engine';
import { parseSave, wrapRun } from '../../src/core/save';
import { buyCheck, shopLineup, shopPrice, shopStock, shopWanted, takeInValue, tradeable } from '../../src/core/shop';
import type { RunState } from '../../src/core/types';
import { foundRun } from './fixtures';

const c = CONTENT;

/** 商店街にいる状態（シードを変えると品ぞろえが変わる） */
function atShopping(seed = 5): RunState {
  let s = foundRun(c, 'aoi', 'aoi_b', seed);
  s = step(s, { type: 'begin' }, c);
  s = step(s, { type: 'ackNotice' }, c);
  s.locationId = 'shopping';
  s.phase = 'area';
  return s;
}

function inShop(seed = 5): RunState {
  return step(atShopping(seed), { type: 'shop', action: 'enter' }, c);
}

describe('物々交換の店（P4）', () => {
  it('交換できる物には、すべて価値がある。大事な物・車・拠点のしかけ・遺品は交換できない', () => {
    for (const it of c.items) {
      const ok = tradeable(c, { kind: 'item', id: it.id });
      if (it.category === 'key' || it.category === 'vehicle' || it.category === 'base' || it.noTrade) expect(ok).toBe(false);
      else {
        expect(ok).toBe(true);
        expect(it.value).toBeGreaterThan(0);
      }
    }
    expect(tradeable(c, { kind: 'item', id: 'w_kitchen_knife' })).toBe(false);
  });

  it('商店街でだけ入れる。入ると10分かかり、絶望値は変わらない', () => {
    const s = atShopping();
    const t = step(s, { type: 'shop', action: 'enter' }, c);
    expect(t.shop.inside).toBe(true);
    expect(t.clock).toBe(s.clock + 10);
    expect(t.despair).toBe(s.despair);
    const home = { ...structuredClone(s), locationId: 'residential' };
    expect(() => step(home, { type: 'shop', action: 'enter' }, c)).toThrow();
  });

  it('渡すと帳面に価値の7割がつく（欲しがっている種類は満額）。帳面の分だけもらえる', () => {
    let s = inShop();
    const water = s.inventory.findIndex((e) => e.itemId === 'c_water');
    const wantedFood = shopWanted(s, c)?.id === 'food';
    s = step(s, { type: 'shopSell', kind: 'item', index: water }, c);
    expect(s.shop.credit).toBe(wantedFood ? 15 : Math.floor(15 * 0.7));
    expect(s.inventory.some((e) => e.itemId === 'c_water')).toBe(false);
    // 貸しが足りない品物はもらえない
    const expensive = shopStock(s, c).find((g) => shopPrice(s, c, g.ref) > s.shop.credit);
    if (expensive) expect(buyCheck(s, c, expensive.slot).reason).toBe('貸しが足りない');
  });

  it('もらうと帳面から引かれ、その枠は店から消える。売って買い戻すと必ず損をする', () => {
    let s = inShop();
    s.shop.credit = 200;
    const g = shopStock(s, c)[0]!;
    const price = shopPrice(s, c, g.ref);
    s = step(s, { type: 'shopBuy', slot: g.slot }, c);
    expect(s.shop.credit).toBe(200 - price);
    expect(shopStock(s, c).some((x) => x.slot === g.slot)).toBe(false);
    expect(() => step(s, { type: 'shopBuy', slot: g.slot }, c)).toThrow();
    for (const x of c.shop.stock) expect(takeInValue(s, c, x)).toBeLessThanOrEqual(shopPrice(s, c, x));
  });

  it('耐久が減った武器は、価値も下がる', () => {
    const s = inShop();
    const full = { itemId: 'w_iron_pipe', qty: 1, durability: 15 };
    const worn = { itemId: 'w_iron_pipe', qty: 1, durability: 5 };
    expect(takeInValue(s, c, { kind: 'item', id: 'w_iron_pipe' }, worn)).toBeLessThan(takeInValue(s, c, { kind: 'item', id: 'w_iron_pipe' }, full));
  });

  it('品ぞろえはシードと依頼の数だけで決まる。依頼を終えると入れ替わり、買った枠も戻る', () => {
    const a = inShop(5);
    const b = inShop(5);
    expect(shopLineup(a, c)).toEqual(shopLineup(b, c));
    expect(shopLineup(a, c)).toHaveLength(c.shop.stockSize);
    a.shop.credit = 999;
    const g = shopStock(a, c)[0]!;
    const x = step(a, { type: 'shopBuy', slot: g.slot }, c);
    // 依頼を1つ終えた
    const done = structuredClone(x);
    done.quests[0]!.done = true;
    expect(shopStock(done, c)).toHaveLength(c.shop.stockSize);
    // シードをいくつか変えると、品ぞろえも変わる
    const lineups = new Set([1, 2, 3, 4, 6, 7, 8].map((seed) => JSON.stringify(shopLineup(inShop(seed), c))));
    expect(lineups.size).toBeGreaterThan(1);
  });

  it('品ぞろえを見るだけでは、ゲームの乱数を使わない', () => {
    const s = inShop();
    const rng = JSON.stringify(s.rng);
    shopStock(s, c);
    shopWanted(s, c);
    expect(JSON.stringify(s.rng)).toBe(rng);
  });

  it('崩壊で値段が変わる：断水で水が2倍、警察機能の崩壊で店の品物が1.5倍（引き取りは変わらない）', () => {
    const s = inShop();
    const water = { kind: 'item' as const, id: 'c_water' };
    const before = shopPrice(s, c, water);
    s.worldChanges.push('WC02');
    expect(shopPrice(s, c, water)).toBe(before * 2);
    const bandage = { kind: 'item' as const, id: 'm_bandage' };
    const take = takeInValue(s, c, bandage);
    s.worldChanges.push('WC08');
    expect(shopPrice(s, c, bandage)).toBe(Math.floor(30 * 1.5));
    expect(takeInValue(s, c, bandage)).toBe(take);
  });

  it('店の外の操作をすると、店を出たことになる', () => {
    const s = inShop();
    const t = step(s, { type: 'explore', careful: false }, c);
    expect(t.shop.inside).toBe(false);
    const u = step(inShop(), { type: 'shop', action: 'leave' }, c);
    expect(u.shop.inside).toBe(false);
  });

  it('前の形（P3手直し）のセーブは、帳面が空の店として読み込める', () => {
    const s = inShop();
    const old = structuredClone(wrapRun(s)) as unknown as Record<string, unknown>;
    const run = old['run'] as Record<string, unknown>;
    delete run['shop'];
    run['contentVersion'] = 4;
    old['schemaVersion'] = 4;
    old['contentVersion'] = 4;
    const r = parseSave(old, c);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.save.run.shop).toEqual({ inside: false, visited: false, credit: 0, round: 0, bought: [] });
  });
});
