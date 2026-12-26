import { describe, expect, it } from 'vitest';
import { AP_CAP, apMax, canReserve, rollOpening, startCombat } from '../../src/core/combat';
import { CONTENT } from '../../src/core/content';
import { applyEffect, choiceCheckMod, craftCost, newRun, repairMod, startEvent, step } from '../../src/core/engine';
import { Rng } from '../../src/core/rng';
import { changeMind, checkMod, companionDecodeBonus, type Ctx } from '../../src/core/rules';
import type { RunState } from '../../src/core/types';

const c = CONTENT;

function ctxOf(s: RunState): Ctx {
  return { s, c, rng: Rng.fromState(s.rng), changes: [] };
}

/** 仲間を1人連れて拠点にいる状態 */
function withCompanion(id: string, seed = 3, trust?: number): RunState {
  let s = newRun(c, 'miho', 'miho_a', seed);
  s.companions = []; // 美穂は最初から千鶴がいるので、外してから
  s = step(s, { type: 'begin' }, c);
  s = step(s, { type: 'ackNotice' }, c);
  applyEffect(ctxOf(s), { type: 'recruit', companionId: id });
  if (trust !== undefined) s.companions[0]!.trust = trust;
  return s;
}

function fight(s: RunState, enemies: string[]): RunState {
  const ctx = ctxOf(s);
  startCombat(ctx, { enemies, start: 'first' });
  s.rng = ctx.rng.toState();
  s.phase = 'combat';
  return s;
}

describe('仲間5人（P4後半④）', () => {
  it('仲間は8人。新しい5人は、それぞれのエリアの加入イベントで会える', () => {
    expect(c.companions).toHaveLength(8);
    const where: Record<string, string> = { otsuka: 'station', makoto: 'industrial', mio: 'school', kato: 'highway', ritsu: 'river' };
    for (const [id, area] of Object.entries(where)) {
      const ev = c.events.find((e) => e.companion === id)!;
      expect(ev.area).toBe(area);
    }
    expect(c.companions.find((x) => x.id === 'sayuri')!.role).toBe('薬剤師');
  });

  it('大塚：戦闘のAP+1（上限12）。信頼40から不意打ちを受けない', () => {
    const base = withCompanion('chizuru');
    const s = withCompanion('otsuka', 3, 20);
    expect(apMax(s, c)).toBe(apMax(base, c) + 1);
    expect(apMax(s, c)).toBeLessThanOrEqual(AP_CAP);
    expect(rollOpening(ctxOf(s), 'ambush')).toBe('ambush');
    s.companions[0]!.trust = 40;
    expect(rollOpening(ctxOf(s), 'ambush')).toBe('normal');
  });

  it('大塚：押さえこむは音を出さない', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const s = fight(withCompanion('otsuka', seed), ['EN01']);
      const t = s.combat!.enemies[0]!.uid;
      const next = step(s, { type: 'combatExecute', actions: [{ action: 'ask', target: t, companionId: 'otsuka' }] }, c);
      expect(next.combat!.noise).toBe(0);
    }
  });

  it('誠：工作の素材が1つ少なくてすむ。信頼40から修理の判定+2', () => {
    const recipe = c.recipes.find((r) => r.materials.some((m) => m.qty >= 2))!;
    const top = Math.max(...recipe.materials.map((m) => m.qty));
    const base = withCompanion('chizuru');
    const s = withCompanion('makoto', 3, 20);
    const sum = (list: { qty: number }[]): number => list.reduce((n, m) => n + m.qty, 0);
    expect(sum(craftCost(s, c, recipe.id))).toBe(sum(craftCost(base, c, recipe.id)) - 1);
    expect(Math.max(...craftCost(s, c, recipe.id).map((m) => m.qty))).toBeLessThanOrEqual(top);
    expect(repairMod(s, c)).toBe(repairMod(base, c));
    s.companions[0]!.trust = 40;
    expect(repairMod(s, c)).toBe(repairMod(base, c) + 2);
  });

  it('ミオ：戦闘では頼めない。精神力の減少−1、信頼80からは−2', () => {
    const s = fight(withCompanion('mio', 3, 30), ['EN01']);
    expect(canReserve(s, c, [], { action: 'ask', target: s.combat!.enemies[0]!.uid, companionId: 'mio' }).ok).toBe(false);
    const t = withCompanion('mio', 3, 30);
    const m = t.player.mind;
    changeMind(ctxOf(t), -2);
    expect(t.player.mind).toBe(m - 1);
    t.companions[0]!.trust = 80;
    changeMind(ctxOf(t), -2);
    expect(t.player.mind).toBe(m - 1);
    expect(c.companions.find((x) => x.id === 'mio')!.talk.some((l) => l.id === 'brave' && l.minTrust === 80)).toBe(true);
  });

  it('加藤：魅力+1。威嚇は人間（主を除く）にだけ使え、成功すると相手が去る', () => {
    const base = withCompanion('chizuru');
    expect(checkMod(withCompanion('kato'), c, 'CHA')).toBe(checkMod(base, c, 'CHA') + 1);
    const echo = fight(withCompanion('kato'), ['EN01']);
    expect(canReserve(echo, c, [], { action: 'ask', target: echo.combat!.enemies[0]!.uid, companionId: 'kato' }).ok).toBe(false);
    const boss = fight(withCompanion('kato'), ['BOSS_HU_LEADER']);
    expect(canReserve(boss, c, [], { action: 'ask', target: boss.combat!.enemies[0]!.uid, companionId: 'kato' }).ok).toBe(false);
    for (let seed = 1; seed <= 30; seed++) {
      const s = fight(withCompanion('kato', seed), ['HU01']);
      const t = s.combat!.enemies[0]!.uid;
      expect(canReserve(s, c, [], { action: 'ask', target: t, companionId: 'kato' }).ok).toBe(true);
      const next = step(s, { type: 'combatExecute', actions: [{ action: 'ask', target: t, companionId: 'kato' }] }, c);
      if (next.combat!.enemies[0]!.gone) {
        expect(next.stats.kills).toBe(0);
        return;
      }
    }
    throw new Error('威嚇が一度も成功しなかった');
  });

  it('加藤：信頼40から、人間のイベントの判定+2', () => {
    const s = withCompanion('kato', 3, 20);
    const ev = c.events.find((e) => e.id === 'ev_hu_checkpoint')!;
    const ctx = ctxOf(s);
    startEvent(ctx, ev);
    const ch = ev.nodes['start']!.choices.find((x) => x.id === 'show')!;
    const before = choiceCheckMod(s, c, ch);
    s.companions[0]!.trust = 40;
    expect(choiceCheckMod(s, c, ch)).toBe(before + 2);
  });

  it('律：解読+1。信頼40から、1依頼に1回だけ判定の失敗を振り直す', () => {
    expect(companionDecodeBonus(withCompanion('ritsu'), c)).toBe(1);
    const s = withCompanion('ritsu', 3, 40);
    s.player.stats.CHA = -30;
    const ev = c.events.find((e) => e.id === 'ev_hu_checkpoint')!;
    const ctx = ctxOf(s);
    startEvent(ctx, ev);
    s.rng = ctx.rng.toState();
    s.phase = 'event';
    const t = step(s, { type: 'choose', choiceId: 'show' }, c);
    expect(t.event!.result!.text).toContain('律の助言で、もう一度');
    expect(t.companions[0]!.usedThisQuest).toBe(true);
    // 画面で2回振って見せるための記録
    expect(t.lastRoll).toMatchObject({ helper: '律' });
    expect(t.lastRoll!.dice).toHaveLength(2);
  });

  it('律：聞き取るはエコーズの応え方を1手明かす（人間には使えない）', () => {
    const human = fight(withCompanion('ritsu'), ['HU01']);
    expect(canReserve(human, c, [], { action: 'ask', target: human.combat!.enemies[0]!.uid, companionId: 'ritsu' }).ok).toBe(false);
    for (let seed = 1; seed <= 30; seed++) {
      const s = fight(withCompanion('ritsu', seed), ['EN02']);
      const t = s.combat!.enemies[0]!.uid;
      const next = step(s, { type: 'combatExecute', actions: [{ action: 'ask', target: t, companionId: 'ritsu' }] }, c);
      if (next.combat!.enemies[0]!.known > 0) return;
    }
    throw new Error('一度も聞き取れなかった');
  });
});
