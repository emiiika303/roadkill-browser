import { describe, expect, it } from 'vitest';
import { canReserve, startCombat } from '../../src/core/combat';
import { ASK_FEAR, ASK_REFUSE_FEAR, ASK_TRUST, askPercent } from '../../src/core/companions';
import { CONTENT } from '../../src/core/content';
import { applyEffect, newRun, step } from '../../src/core/engine';
import { Rng } from '../../src/core/rng';
import type { Ctx } from '../../src/core/rules';
import type { CombatAction, RunState } from '../../src/core/types';

const c = CONTENT;

function ctxOf(s: RunState): Ctx {
  return { s, c, rng: Rng.fromState(s.rng), changes: [] };
}

/** 仲間を1人連れて戦闘に入る */
function fight(companionId: string, seed = 3, enemies = ['EN01']): RunState {
  let s = newRun(c, 'aoi', 'aoi_b', seed);
  s = step(s, { type: 'begin' }, c);
  s = step(s, { type: 'ackNotice' }, c);
  s.locationId = 'residential';
  applyEffect(ctxOf(s), { type: 'recruit', companionId });
  const ctx = ctxOf(s);
  startCombat(ctx, { enemies, start: 'first' });
  s.rng = ctx.rng.toState();
  s.phase = 'combat';
  return s;
}

function ask(s: RunState, id: string): CombatAction {
  const t = s.combat!.enemies.find((e) => !e.dead)!.uid;
  return { action: 'ask', target: t, companionId: id };
}

describe('仲間に頼む（P4）', () => {
  it('成功率は信頼+30%、最大90%', () => {
    const s = fight('chizuru');
    const st = s.companions[0]!;
    expect(st.trust).toBe(30);
    expect(askPercent(st)).toBe(60);
    st.trust = 75;
    expect(askPercent(st)).toBe(90);
  });

  it('同行している仲間に、1戦闘1回だけ頼める。4AP', () => {
    const s = fight('gen');
    const a = ask(s, 'gen');
    expect(canReserve(s, c, [], a).ok).toBe(true);
    expect(canReserve(s, c, [a], a).ok).toBe(false);
    expect(canReserve(s, c, [], { ...a, companionId: 'sayuri' }).ok).toBe(false);
    // 攻撃3AP＋頼む4AP＋攻撃3AP＝10AP（素手）。もう1回攻撃は入らない
    const t = a.target!;
    const hit: CombatAction = { action: 'attack', target: t };
    expect(canReserve(s, c, [hit, a, hit], hit).ok).toBe(false);
    const next = step(s, { type: 'combatExecute', actions: [a] }, c);
    if (!next.combat!.over) expect(canReserve(next, c, [], ask(next, 'gen')).ok).toBe(false);
  });

  it('恐怖70以上なら頼めない（APは使わない）', () => {
    const s = fight('chizuru');
    s.companions[0]!.fear = ASK_REFUSE_FEAR;
    const r = canReserve(s, c, [], ask(s, 'chizuru'));
    expect(r.ok).toBe(false);
    expect(r.reason).toBe('怖がって動けない');
  });

  it('噛まれて去る途中の仲間には頼めない', () => {
    const s = fight('sayuri');
    s.companions[0]!.status = 'bitten';
    expect(canReserve(s, c, [], { action: 'ask', companionId: 'sayuri' }).ok).toBe(false);
  });

  it('頼むたびに恐怖+5、成功すれば信頼+3', () => {
    let successes = 0;
    let failures = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const s = fight('chizuru', seed, ['BOSS_OLDMAN']);
      const hp = s.combat!.enemies[0]!.hp;
      s.combat!.enemies[0]!.intent = 'stunned';
      const st = s.companions[0]!;
      const t = step(s, { type: 'combatExecute', actions: [ask(s, 'chizuru')] }, c);
      const after = t.companions[0]!;
      expect(after.fear).toBe(st.fear + ASK_FEAR);
      const ok = t.combat!.roundLog.some((l) => l.includes('一閃'));
      if (ok) {
        successes++;
        expect(after.trust).toBe(st.trust + ASK_TRUST);
        expect(t.combat!.enemies[0]!.hp).toBe(hp - 12);
      } else {
        failures++;
        expect(after.trust).toBe(st.trust);
        expect(t.combat!.enemies[0]!.hp).toBe(hp);
      }
    }
    expect(successes).toBeGreaterThan(0);
    expect(failures).toBeGreaterThan(0);
  });

  it('源さん：成功すると敵が1ターン止まる。騒音は成功・失敗とも+2（長雨で+1）', () => {
    let stopped = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const s = fight('gen', seed, ['BOSS_OLDMAN']);
      const t = step(s, { type: 'combatExecute', actions: [ask(s, 'gen')] }, c);
      expect(t.combat!.noise).toBeGreaterThanOrEqual(1);
      if (t.combat!.roundLog.some((l) => l.includes('足を止めた'))) {
        stopped++;
        expect(t.combat!.roundLog.some((l) => l.includes('動かない'))).toBe(true);
      }
    }
    expect(stopped).toBeGreaterThan(0);
  });

  it('小百合：成功すると体力+4（治療品は使わない）', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const s = fight('sayuri', seed);
      s.player.hp = 10;
      const items = JSON.stringify(s.inventory);
      const t = step(s, { type: 'combatExecute', actions: [{ action: 'ask', companionId: 'sayuri' }] }, c);
      expect(JSON.stringify(t.inventory)).toBe(items);
      if (t.combat!.roundLog.some((l) => l.includes('消毒して押さえた'))) {
        expect(t.combat!.roundLog).toContain('（体力+4）');
        return;
      }
    }
    throw new Error('成功する場面が見つからない');
  });

  it('頼んだ仲間は、ときどき噛まれる（千鶴10%）。噛まれると去る流れに入る', () => {
    let bitten = 0;
    const N = 300;
    for (let seed = 1; seed <= N; seed++) {
      const s = fight('chizuru', seed, ['BOSS_OLDMAN']);
      const t = step(s, { type: 'combatExecute', actions: [ask(s, 'chizuru')] }, c);
      if (t.companions[0]!.status === 'bitten') {
        bitten++;
        expect(t.companions[0]!.bittenAt).not.toBeNull();
      }
    }
    expect(bitten / N).toBeGreaterThan(0.04);
    expect(bitten / N).toBeLessThan(0.18);
  });

  it('同じシード・同じ入力なら同じ結果', () => {
    const a = fight('chizuru', 11);
    const b = fight('chizuru', 11);
    const x = step(a, { type: 'combatExecute', actions: [ask(a, 'chizuru')] }, c);
    const y = step(b, { type: 'combatExecute', actions: [ask(b, 'chizuru')] }, c);
    expect(JSON.stringify(x)).toBe(JSON.stringify(y));
  });
});
