import { describe, expect, it } from 'vitest';
import { apMax, executeRound, startCombat, useItemEffect, weaponRange } from '../../src/core/combat';
import { byId, CONTENT } from '../../src/core/content';
import { recruit } from '../../src/core/companions';
import { step } from '../../src/core/engine';
import { Rng } from '../../src/core/rng';
import { activeMeal, addAreaNoise, addTime, changeHp, changeMind, checkDefeat, type Ctx } from '../../src/core/rules';
import { parseSave, wrapRun } from '../../src/core/save';
import type { RunState } from '../../src/core/types';
import { mealEffectText, mealText, swapText } from '../../src/ui/meal';
import { foundRun } from './fixtures';

const c = CONTENT;
const ctxOf = (s: RunState): Ctx => ({ s, c, rng: new Rng(1), changes: [] });

function inHub(): RunState {
  let s = foundRun(c, 'aoi', 'aoi_a', 1);
  s = step(s, { type: 'begin' }, c);
  while (s.phase === 'notice') s = step(s, { type: 'ackNotice' }, c);
  return s;
}
function eat(id: string, s = inHub()): Ctx {
  const ctx = ctxOf(s);
  useItemEffect(ctx, id);
  return ctx;
}

describe('しばらく効く料理（GDD C97）', () => {
  it('6時間で切れる。効くのは1つだけで、あとから食べた物に入れかわる', () => {
    const ctx = eat('c_bento');
    const { s } = ctx;
    const base = apMax(inHub(), c);
    expect(ctx.changes).toContain('弁当が効いている（6時間）');
    addTime(ctx, 330);
    expect(apMax(s, c)).toBe(base + 1);
    useItemEffect(ctx, 'c_curry');
    expect(apMax(s, c)).toBe(base);
    expect(activeMeal(s, c)).toMatchObject({ label: 'カレー', left: 360 });
    addTime(ctx, 360);
    expect(activeMeal(s, c)).toBeNull();
  });

  it('休むと6時間たつので、効き目は切れる', () => {
    const { s } = eat('c_zosui');
    expect(activeMeal(step(s, { type: 'rest' }, c), c)).toBeNull();
  });

  it('雑炊：倒れる一撃を1回だけ、体力1でこらえる', () => {
    const ctx = eat('c_zosui');
    const { s } = ctx;
    s.player.hp = 5;
    changeHp(ctx, -4);
    expect(activeMeal(s, c)).not.toBeNull();
    changeHp(ctx, -9);
    expect(s.player.hp).toBe(1);
    expect(checkDefeat(ctx)).toBe(false);
    expect(ctx.changes).toContain('雑炊のおかげで、こらえた');
    changeHp(ctx, -1);
    expect(checkDefeat(ctx)).toBe(true);
  });

  it('雑炊：戦闘でこらえた時は、ログに文が出る', () => {
    let seen = false;
    for (let seed = 1; seed < 80 && !seen; seed++) {
      const ctx = { ...eat('c_zosui'), rng: new Rng(seed) };
      const { s } = ctx;
      startCombat(ctx, { enemies: ['EN01'], start: 'first' });
      for (let i = 0; i < 6 && !s.combat?.over; i++) {
        s.player.hp = 1;
        const had = s.player.meal;
        executeRound(ctx, []);
        if (had && !s.player.meal) {
          seen = true;
          expect(JSON.stringify(s.combat)).toContain('倒れずに、こらえた');
          break;
        }
      }
    }
    expect(seen).toBe(true);
  });

  it('みそ汁：精神力の減りが毎回1少ない。増える分は変わらない', () => {
    const ctx = eat('c_miso');
    const { s } = ctx;
    s.player.mind = 10;
    changeMind(ctx, -3);
    expect(s.player.mind).toBe(8);
    changeMind(ctx, -1);
    expect(s.player.mind).toBe(8);
    changeMind(ctx, 2);
    expect(s.player.mind).toBe(10);
  });

  it('カレー：攻撃のダメージ+2。気配が増える時だけ、1多く増える', () => {
    const plain = inHub();
    const ctx = eat('c_curry');
    const { s } = ctx;
    for (const strong of [false, true]) expect(weaponRange(s, c, strong)).toEqual(weaponRange(plain, c, strong).map((n) => n + 2));
    s.areaNoise = { [s.locationId]: 3 };
    addAreaNoise(ctx, 1);
    expect(s.areaNoise[s.locationId]).toBe(5);
    addAreaNoise(ctx, -2);
    expect(s.areaNoise[s.locationId]).toBe(3);
  });

  it('千鶴がいると9時間もつ。温かい食事は、いっしょにいる仲間の恐怖を3下げる', () => {
    const s = inHub();
    recruit(ctxOf(s), 'chizuru');
    s.companions[0]!.fear = 20;
    expect(activeMeal(eat('c_bento', s).s, c)?.left).toBe(540);
    eat('c_hot_meal', s);
    expect(s.companions[0]!.fear).toBe(17);
    // 温かい食事は、いま効いている料理と入れかわらない
    expect(activeMeal(s, c)?.label).toBe('弁当');
  });

  it('前の版のセーブ：弁当の効き目を時間に直し、新しい料理の作り方を足す', () => {
    const old = JSON.parse(JSON.stringify(wrapRun(inHub())));
    old.run.player.mealAp = 1;
    old.run.knownRecipes = old.run.knownRecipes.filter((id: string) => id !== 'r_miso' && id !== 'r_curry');
    const r = parseSave(old, c);
    if (!r.ok) throw new Error(r.reason);
    expect(r.save.run.player).not.toHaveProperty('mealAp');
    expect(activeMeal(r.save.run, c)?.label).toBe('弁当');
    expect(r.save.run.knownRecipes).toEqual(expect.arrayContaining(['r_miso', 'r_curry']));
    const now = parseSave(JSON.parse(JSON.stringify(wrapRun(eat('c_curry').s))), c);
    expect(now.ok && now.save.run.player.meal?.itemId).toBe('c_curry');
    old.run.player.meal = { itemId: 'x', until: 1 };
    delete old.run.player.mealAp;
    expect(parseSave(old, c).ok).toBe(false);
  });

  it('画面の文：残り時間・効き目・入れかわる知らせ', () => {
    const meal = byId(c.items, 'c_zosui').use!.meal!;
    expect([360, 270, 60, 30].map((left) => mealText({ ...meal, left }))).toEqual(['雑炊 あと6時間', '雑炊 あと4時間半', '雑炊 あと1時間', '雑炊 あと30分']);
    expect(mealEffectText(byId(c.items, 'c_curry').use!.meal!)).toContain('ダメージ+2');
    expect(swapText(meal, meal)).toBe('（いまの「雑炊」と入れかわる）');
    expect(swapText(null, meal)).toBe('');
    expect(swapText(meal, undefined)).toBe('');
  });
});
