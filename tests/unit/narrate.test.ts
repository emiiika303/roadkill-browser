import { describe, expect, it } from 'vitest';
import { CONTENT as c } from '../../src/core/content';
import { intentLabel, startCombat } from '../../src/core/combat';
import { newRun, step } from '../../src/core/engine';
import { Rng } from '../../src/core/rng';
import type { Ctx } from '../../src/core/rules';
import type { CombatAction, RunState } from '../../src/core/types';
import { isNote } from '../../src/ui/combatLog';

const EN01 = c.enemies.find((e) => e.id === 'EN01')!;
const N = EN01.narration!;

function fight(seed: number, start: 'first' | 'normal' | 'ambush' = 'normal', weapon: string | null = null): RunState {
  let s = newRun(c, 'aoi', 'aoi_a', seed);
  s = step(s, { type: 'begin' }, c);
  s = step(s, { type: 'ackNotice' }, c);
  s.locationId = 'residential';
  s.companions = [];
  s.player.hp = s.player.hpMax = 99;
  s.equipment.armor = null;
  s.equipment.weapon = weapon ? { itemId: weapon, qty: 1, durability: 99 } : null;
  const ctx: Ctx = { s, c, rng: Rng.fromState(s.rng), changes: [] };
  startCombat(ctx, { enemies: ['EN01'], start });
  s.rng = ctx.rng.toState();
  s.phase = 'combat';
  return s;
}
const run = (s: RunState, actions: CombatAction[]): RunState => step(s, { type: 'combatExecute', actions }, c);
const lines = (s: RunState): string => s.combat!.roundLog.join('\n');
const has = (text: string, list: readonly string[]): boolean => list.some((x) => text.includes(x.replaceAll('{item}', '')));

describe('戦闘の語り', () => {
  it('始まり方（先制・ふつう・不意打ち）で、出会いの文が変わる', () => {
    for (const k of ['first', 'normal', 'ambush'] as const) {
      const t = lines(fight(3, k));
      expect(t).toContain(N.open[k][0]);
      expect(t).not.toContain('\u0000');
    }
  });

  it('ターンの終わりの語りは、画面に出る予兆と同じ動き', () => {
    for (let seed = 1; seed < 25; seed++) {
      let s = fight(seed);
      for (let i = 0; i < 4 && s.phase === 'combat' && !s.combat!.over; i++) {
        const e = s.combat!.enemies.find((x) => x.enemyId === 'EN01')!;
        if (e.intent !== 'stunned' && s.combat!.enemies.length === 1) {
          const last = s.combat!.roundLog[s.combat!.roundLog.length - 1]!;
          expect(N.sign[e.intent as 'bite'], intentLabel(c, e).action).toContain(last);
        }
        s = run(s, []);
      }
    }
  });

  it('噛みつきの予告のあとは、必ず噛まれる文になる。構えると、受けた文に変わる', () => {
    for (let seed = 1; seed < 25; seed++) {
      const a = fight(seed);
      a.combat!.enemies[0]!.intent = 'bite';
      expect(has(lines(run(a, [])), N.bite.any)).toBe(true);
      const b = fight(seed);
      b.combat!.enemies[0]!.intent = 'bite';
      expect(has(lines(run(b, [{ action: 'guard' }])), N.bite.guard)).toBe(true);
    }
  });

  it('武器ごとに文が変わり、同じ文は続かない', () => {
    for (const id of Object.keys(c.combatText.styles)) {
      for (let seed = 1; seed < 6; seed++) {
        const s = fight(seed, 'first', id);
        s.combat!.enemies[0]!.hp = 99;
        const t = run(s, [{ action: 'attack', target: 1 }, { action: 'attack', target: 1 }]).combat!.roundLog.filter((l) => !isNote(l));
        expect(t[0]).not.toBe(t[1]);
        expect(t.join('')).not.toMatch(/\{|undefined/);
      }
    }
  });

  it('語りを選んでも、ゲームの乱数は進まない（結果は変わらない）', () => {
    const a = fight(7);
    const b = structuredClone(a);
    b.combat!.said = { 'hit.fist': 5, 'EN01.bite.any': 2, 'EN01.sign.bite': 1 };
    const x = run(a, [{ action: 'attack', target: 1 }]);
    const y = run(b, [{ action: 'attack', target: 1 }]);
    expect(y.rng).toEqual(x.rng);
    expect(y.player.hp).toBe(x.player.hp);
    expect(y.combat!.enemies).toEqual(x.combat!.enemies);
  });
});
