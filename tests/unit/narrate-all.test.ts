import { describe, expect, it } from 'vitest';
import { startCombat } from '../../src/core/combat';
import { CONTENT as c } from '../../src/core/content';
import { newRun, step } from '../../src/core/engine';
import { splitLog } from '../../src/core/narrate';
import { Rng } from '../../src/core/rng';
import type { Ctx } from '../../src/core/rules';
import type { CombatAction, RunState } from '../../src/core/types';
import { isNote } from '../../src/ui/combatLog';

const START = ['first', 'normal', 'ambush'] as const;

function fight(enemies: string[], seed: number, start: (typeof START)[number], who = 'aoi'): RunState {
  const ch = c.characters.find((x) => x.id === who)!;
  let s = newRun(c, who, ch.traitSets[0]!.id, seed);
  s = step(s, { type: 'begin' }, c);
  while (s.phase === 'notice') s = step(s, { type: 'ackNotice' }, c);
  s.locationId = 'residential';
  s.companions = [];
  s.player.hp = s.player.hpMax = 999;
  s.player.mind = s.player.mindMax = 999;
  s.player.infection = 30;
  const ctx: Ctx = { s, c, rng: Rng.fromState(s.rng), changes: [] };
  startCombat(ctx, { enemies, start });
  s.rng = ctx.rng.toState();
  s.phase = 'combat';
  return s;
}

/** 画面に出る文を集める */
export const spoken = (s: RunState): string[] => s.combat!.roundLog.flatMap(splitLog).map((x) => x.text);

describe('戦闘の語り：すべての敵', () => {
  for (const def of c.enemies) {
    it(`${def.name}：どの行動でも、文が欠けず、印が残らず、続けて同じ文にならない`, () => {
      const plans: CombatAction['action'][] = ['attack', 'guard', 'push', 'observe', 'talk', 'aim', 'strong'];
      for (let seed = 1; seed <= 6; seed++) {
        let s = fight([def.id], seed, START[seed % 3]!, c.characters[seed % 4]!.id);
        const all = [...spoken(s)];
        for (let i = 0; i < 14 && s.phase === 'combat' && !s.combat!.over; i++) {
          s.combat!.noise = 0;
          const uid = s.combat!.enemies.find((e) => !e.dead)!.uid;
          const e = s.combat!.enemies.find((x) => x.uid === uid)!;
          if (i < 10) e.hp = Math.max(1, Math.round(def.hp * (1 - i / 12)));
          const want: CombatAction[] = [{ action: plans[i % plans.length]!, target: uid }];
          if (def.echo && i === 5) want[0] = { action: 'answer', target: uid, sequence: e.answer.map(() => def.echo!.answer.options.length - 1) };
          if (def.echo && i === 9) want[0] = { action: 'answer', target: uid, sequence: e.answer };
          try {
            s = step(s, { type: 'combatExecute', actions: want }, c);
          } catch {
            s = step(s, { type: 'combatExecute', actions: [] }, c);
          }
          if (s.combat) all.push(...spoken(s));
        }
        for (const [i, t] of all.entries()) {
          expect(t, def.id).not.toMatch(/[{}]|undefined|\[object|null/);
          expect(t.trim(), def.id).not.toBe('');
          if (i > 0 && !isNote(t) && !t.includes('「')) expect(t, `${def.id}：${all[i - 1]}`).not.toBe(all[i - 1]);
        }
      }
    });
  }

  it('同じ呼び方の敵（運転手と最終便の運転手）も、A・Bで呼び分ける', () => {
    const t = spoken(fight(['BOSS_BUS', 'EN10'], 3, 'normal')).join('\n');
    expect(t).toContain('運転手A');
    expect(t).toContain('運転手B');
  });

  it('仲間に頼む文にも「誰が」が入る', () => {
    for (const x of c.companions) if (x.request) for (const t of [x.request.successText, x.request.failText]) for (const l of t.split('\n')) expect(l, t).toMatch(new RegExp(x.name));
  });
});
