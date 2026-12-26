import { describe, expect, it } from 'vitest';
import { actionAp, apMax, canReserve, executeRound, startCombat, useItemEffect } from '../../src/core/combat';
import { CONTENT } from '../../src/core/content';
import { applyEffect, canCraft, startEvent, step } from '../../src/core/engine';
import { Rng } from '../../src/core/rng';
import { addItem, countItem, type Ctx, isNight, nightPenalty, rollLoot } from '../../src/core/rules';
import { raidFight } from '../../src/core/raid';
import { INDOOR_SCENES } from '../../src/core/scenes';
import { shopPrice } from '../../src/core/shop';
import type { RunState } from '../../src/core/types';
import { foundRun } from './fixtures';

const c = CONTENT;

function ctxOf(s: RunState): Ctx {
  return { s, c, rng: Rng.fromState(s.rng), changes: [] };
}

function inHub(seed = 1, char = 'miho', set = 'miho_a'): RunState {
  let s = foundRun(c, char, set, seed);
  s = step(s, { type: 'begin' }, c);
  s = step(s, { type: 'ackNotice' }, c);
  s.companions = []; // 美穂は最初から千鶴がいるので、外す
  s.knownRecipes = s.knownRecipes.filter((r) => r !== 'r_hot_meal' || char !== 'miho');
  return s;
}

function give(s: RunState, itemId: string, qty = 1): void {
  addItem(ctxOf(s), itemId, qty);
}

function fight(s: RunState, enemies: string[], indoor = false): RunState {
  s.player.hp = 999;
  s.player.hpMax = 999;
  const ctx = ctxOf(s);
  startCombat(ctx, { enemies, start: 'first', ...(indoor ? { indoor: true } : {}) });
  s.rng = ctx.rng.toState();
  s.phase = 'combat';
  return s;
}

/** 夜まで時計を進める */
function atNight(s: RunState): RunState {
  while (!isNight(s.clock)) s.clock += 60;
  return s;
}

describe('アイテム50個（P4後半⑤）', () => {
  it('アイテムは50個以上、素材は12種、レシピは22種（うち料理7つ）', () => {
    expect(c.items.length).toBeGreaterThanOrEqual(50);
    expect(c.materials).toHaveLength(12);
    expect(c.recipes).toHaveLength(22);
    for (const id of ['fuel', 'bottle', 'rubber']) expect(c.materials.some((m) => m.id === id)).toBe(true);
  });

  it('火炎瓶を投げると、敵全員に4ダメージ。騒音が上がり、1つ減る', () => {
    const s = fight(inHub(), ['EN01', 'EN01']);
    give(s, 't_molotov', 2);
    const before = s.combat!.enemies.map((e) => e.hp);
    const next = step(s, { type: 'combatExecute', actions: [{ action: 'throw' }] }, c);
    const after = next.combat!.enemies.map((e) => (e.dead ? 0 : e.hp));
    after.forEach((hp, i) => expect(hp).toBeLessThanOrEqual(Math.max(0, before[i]! - 4)));
    // 騒音は+5（雨などの災厄では少し小さくなる）
    const cal = c.calamities.find((x) => x.id === s.calamityId)!;
    expect(next.combat!.noise).toBeGreaterThanOrEqual(5 - cal.noiseReduce);
    expect(countItem(next, 't_molotov')).toBe(1);
  });

  it('火炎瓶は屋内では投げられない。持っていなければ投げられない', () => {
    const inside = fight(inHub(), ['EN01'], true);
    give(inside, 't_molotov');
    expect(canReserve(inside, c, [], { action: 'throw' })).toEqual({ ok: false, reason: '屋内では投げられない' });
    const none = fight(inHub(), ['EN01']);
    expect(canReserve(none, c, [], { action: 'throw' }).ok).toBe(false);
    const one = fight(inHub(), ['EN01']);
    give(one, 't_molotov');
    expect(canReserve(one, c, [], { action: 'throw' }).ok).toBe(true);
    // 1本しかなければ、同じラウンドに2回は投げられない
    expect(canReserve(one, c, [{ action: 'throw' }], { action: 'throw' }).ok).toBe(false);
  });

  it('屋内の場面のイベントで始まる戦闘と、拠点の襲撃は屋内になる', () => {
    const indoorEv = c.events.find((e) => INDOOR_SCENES.has(e.sceneId))!;
    const outdoorEv = c.events.find((e) => !INDOOR_SCENES.has(e.sceneId))!;
    for (const [ev, want] of [[indoorEv, true], [outdoorEv, undefined]] as const) {
      const s = inHub();
      const ctx = ctxOf(s);
      startEvent(ctx, ev);
      applyEffect(ctx, { type: 'combat', enemies: ['EN01'], start: 'first' });
      expect(s.combat?.indoor).toBe(want);
    }
  });

  it('空き缶の鳴子：作ると拠点に仕掛ける（枠を使わない）。襲撃ではいつも先制できる', () => {
    let s = inHub();
    s.knownRecipes.push('r_chimes');
    s.materials['metal'] = 4;
    s.materials['cloth'] = 2;
    const items = s.inventory.length;
    s = step(s, { type: 'craft', recipeId: 'r_chimes' }, c);
    expect(s.base.installed).toEqual(['b_chimes']);
    expect(s.inventory.length).toBe(items);
    expect(canCraft(s, c, 'r_chimes')).toEqual({ ok: false, reason: 'もう仕掛けた' });
    // 襲われた時は、不意打ちになるはずの失敗でも、必ず先に動ける
    startEvent({ s, c, rng: new Rng(1), changes: [] }, c.events.find((e) => e.id === 'ev_raid_key')!);
    expect(raidFight(s, c, ['EN01'], 'ambush')).toEqual({ enemies: ['EN01'], start: 'first' });
  });

  it('料理：食材・水・燃料から作り、体力と精神力が戻る。何度でも作れる', () => {
    const want = { r_onigiri: [1, 0], r_tea: [0, 1], r_hot_meal: [2, 2], r_zosui: [0, 0], r_bento: [0, 0], r_miso: [0, 0], r_curry: [0, 0] } as const;
    for (const [id, [hp, mind]] of Object.entries(want)) {
      let s = inHub();
      const r = c.recipes.find((x) => x.id === id)!;
      if (!s.knownRecipes.includes(id)) s.knownRecipes.push(id);
      s.inventory = [];
      s.materials = { food: 5, water: 5, fuel: 5 };
      s.player.hp = s.player.mind = 5;
      const before = s;
      s = step(s, { type: 'craft', recipeId: id }, c);
      expect(s.clock - before.clock).toBe(30);
      expect(s.despair).toBe(before.despair + 1);
      for (const m of r.materials) expect(s.materials[m.materialId], `${id} ${m.materialId}`).toBe(5 - m.qty);
      s = step(step(s, { type: 'craft', recipeId: id }, c), { type: 'useItem', index: 0 }, c);
      expect([s.player.hp - 5, s.player.mind - 5], id).toEqual([hp, mind]);
      expect(s.inventory[0]).toMatchObject({ itemId: r.resultItemId, qty: 1 });
      expect(s.stats.crafted).toBe(before.stats.crafted);
    }
  });

  it('料理は戦闘中にも2APで食べられる。しばらく効く料理は、戦闘中には食べられない', () => {
    const s = inHub();
    s.inventory = [{ itemId: 'c_bento', qty: 2 }, { itemId: 'c_onigiri', qty: 1 }];
    s.player.hp = 5;
    const base = apMax(s, c);
    const ctx: Ctx = { s, c, rng: new Rng(1), changes: [] };
    useItemEffect(ctx, 'c_bento');
    expect(apMax(s, c)).toBe(base + 1);
    startCombat(ctx, { enemies: ['EN01'], start: 'first' });
    s.combat!.enemies[0]!.hp = 1;
    const eat = { action: 'eat', itemId: 'c_onigiri' } as const;
    expect(canReserve(s, c, [], { action: 'eat', itemId: 'c_bento' }).ok).toBe(false);
    expect(actionAp(s, c, 'eat')).toBe(2);
    expect(canReserve(s, c, [], eat).ok).toBe(true);
    expect(canReserve(s, c, [eat], eat).reason).toBe('料理がない');
    s.combat!.restrained = true;
    expect(canReserve(s, c, [], eat).ok).toBe(false);
    s.combat!.restrained = false;
    s.combat!.enemies[0]!.stun = 9;
    s.combat!.enemies[0]!.intent = 'stunned';
    s.combat!.enemies[0]!.hp = 99;
    executeRound(ctx, [eat]);
    expect(s.player.hp).toBe(6);
    expect(countItem(s, 'c_onigiri')).toBe(0);
    s.combat!.enemies[0]!.hp = 1;
    s.player.stats.STR = 30;
    for (let i = 0; i < 30 && !s.combat!.over; i++) executeRound(ctx, [{ action: 'attack', target: s.combat!.enemies[0]!.uid }]);
    expect(s.combat!.over).toBe('win');
    // 効き目は、戦闘が終わっても時間まで続く
    expect(apMax(s, c)).toBe(base + 1);
  });

  it('手製のランタン：灯すと6時間、夜の不利がない', () => {
    let s = atNight(inHub());
    expect(nightPenalty(s, c)).toBeGreaterThan(0);
    give(s, 't_lantern');
    s = step(s, { type: 'useItem', index: s.inventory.findIndex((e) => e.itemId === 't_lantern') }, c);
    expect(nightPenalty(s, c)).toBe(0);
    s.clock += 360;
    s = atNight(s);
    if ((s.player.lightUntil ?? 0) <= s.clock) expect(nightPenalty(s, c)).toBeGreaterThan(0);
  });

  it('補修キット：装備している武器の耐久を全回復する。武器が傷んでいなければ使えない', () => {
    let s = inHub();
    s.equipment.weapon = { itemId: 'w_nail_bat', qty: 1, durability: 2 };
    give(s, 't_repair_kit');
    const idx = () => s.inventory.findIndex((e) => e.itemId === 't_repair_kit');
    s = step(s, { type: 'useItem', index: idx() }, c);
    expect(s.equipment.weapon!.durability).toBe(byDurability('w_nail_bat'));
    give(s, 't_repair_kit');
    expect(() => step(s, { type: 'useItem', index: idx() }, c)).toThrow('武器は傷んでいない');
    s.equipment.weapon = null;
    expect(() => step(s, { type: 'useItem', index: idx() }, c)).toThrow('直す武器を装備していない');
  });

  it('防咬手袋：掴まれたとき、振りほどきやすい', () => {
    const tries = (glove: boolean): number => {
      let ok = 0;
      for (let seed = 1; seed <= 200; seed++) {
        const s = fight(inHub(seed), ['EN01']);
        s.equipment.armor = glove ? { itemId: 'a_glove', qty: 1, durability: 4 } : null;
        s.combat!.restrained = true;
        const next = step(s, { type: 'combatExecute', actions: [{ action: 'shake' }] }, c);
        if (next.combat?.restrained === false || next.combat?.over) ok++;
      }
      return ok;
    };
    expect(tries(true)).toBeGreaterThan(tries(false));
  });

  it('作り方は、イベントの効果と仲間の加入で覚える（同じものは1回だけ）', () => {
    const s = inHub();
    const ctx = ctxOf(s);
    applyEffect(ctx, { type: 'learnRecipe', recipeId: 'r_molotov' });
    applyEffect(ctx, { type: 'learnRecipe', recipeId: 'r_molotov' });
    expect(s.knownRecipes.filter((r) => r === 'r_molotov')).toHaveLength(1);
    expect(ctx.changes.filter((x) => x.includes('作り方を覚えた'))).toHaveLength(1);
    const teach: Record<string, string> = { chizuru: 'r_hot_meal', makoto: 'r_repair_kit', sayuri: 'r_suppressant' };
    for (const [id, recipe] of Object.entries(teach)) {
      const t = inHub();
      expect(t.companions).toHaveLength(0);
      expect(t.knownRecipes).not.toContain(recipe);
      applyEffect(ctxOf(t), { type: 'recruit', companionId: id });
      expect(t.knownRecipes).toContain(recipe);
    }
    expect(inHub(1, 'nanami', 'nanami_a').knownRecipes).toContain('r_suppressant');
    for (const r of ['r_molotov', 'r_glove', 'r_lantern', 'r_chimes']) {
      expect(c.events.some((e) => Object.values(e.nodes).some((n) => n.choices.some((ch) => [ch.success, ch.failure].some((o) => o?.effects?.some((x) => x.type === 'learnRecipe' && x.recipeId === r)))))).toBe(true);
    }
  });

  it('燃料の枯渇：燃料が見つかる量が半分、八木質店の燃料は2倍', () => {
    const count = (wc: boolean): number => {
      const s = inHub();
      if (wc) s.worldChanges.push('WC11');
      const ctx = ctxOf(s);
      let n = 0;
      for (let i = 0; i < 400; i++) {
        s.materials['fuel'] = 0;
        rollLoot(ctx, 'highway');
        n += s.materials['fuel'] ?? 0;
      }
      return n;
    };
    const normal = count(false);
    const scarce = count(true);
    expect(scarce).toBeLessThan(normal * 0.75);
    const s = inHub();
    const base = shopPrice(s, c, { kind: 'material', id: 'fuel' });
    s.worldChanges.push('WC11');
    expect(shopPrice(s, c, { kind: 'material', id: 'fuel' })).toBe(base * 2);
  });
});

function byDurability(id: string): number | undefined {
  return c.items.find((i) => i.id === id)?.durability;
}
