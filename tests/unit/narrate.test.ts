import { describe, expect, it } from 'vitest';
import { CONTENT as c } from '../../src/core/content';
import { intentLabel, startCombat } from '../../src/core/combat';
import { newRun, step } from '../../src/core/engine';
import { Rng } from '../../src/core/rng';
import type { Ctx } from '../../src/core/rules';
import type { CombatAction, RunState } from '../../src/core/types';
import { splitLog } from '../../src/core/narrate';
import { isNote } from '../../src/ui/combatLog';

const EN01 = c.enemies.find((e) => e.id === 'EN01')!;
const N = EN01.narration!;

function fight(seed: number, start: 'first' | 'normal' | 'ambush' = 'normal', weapon: string | null = null, enemies = ['EN01']): RunState {
  let s = newRun(c, 'aoi', 'aoi_a', seed);
  s = step(s, { type: 'begin' }, c);
  s = step(s, { type: 'ackNotice' }, c);
  s.locationId = 'residential';
  s.companions = [];
  s.player.hp = s.player.hpMax = 99;
  s.equipment.armor = null;
  s.equipment.weapon = weapon ? { itemId: weapon, qty: 1, durability: 99 } : null;
  const ctx: Ctx = { s, c, rng: Rng.fromState(s.rng), changes: [] };
  startCombat(ctx, { enemies, start });
  s.rng = ctx.rng.toState();
  s.phase = 'combat';
  return s;
}
const run = (s: RunState, actions: CombatAction[]): RunState => step(s, { type: 'combatExecute', actions }, c);
const rows = (s: RunState) => s.combat!.roundLog.flatMap(splitLog);
const lines = (s: RunState): string => rows(s).map((x) => x.text).join('\n');
const fill = (x: string): string => x.replaceAll('{who}', '帰宅者').replaceAll('{me}', '葵');
const has = (text: string, list: readonly string[]): boolean => list.some((x) => text.includes(fill(x)));

describe('戦闘の語り', () => {
  it('始まり方（先制・ふつう・不意打ち）で、出会いの文が変わる', () => {
    for (const k of ['first', 'normal', 'ambush'] as const) {
      const t = lines(fight(3, k));
      expect(t).toContain(fill(N.open[k][0]!));
      // 印は、画面に出る文には残らない
      expect([...t].every((ch) => ch === '\n' || ch.charCodeAt(0) > 31)).toBe(true);
    }
  });

  it('ターンの終わりの語りは、画面に出る予兆と同じ動き', () => {
    for (let seed = 1; seed < 25; seed++) {
      let s = fight(seed);
      for (let i = 0; i < 4 && s.phase === 'combat' && !s.combat!.over; i++) {
        const e = s.combat!.enemies.find((x) => x.enemyId === 'EN01')!;
        if (e.intent !== 'stunned' && s.combat!.enemies.length === 1) {
          const last = rows(s).at(-1)!.text;
          // 大きな一撃の前ぶれは、ふつうの噛みつきと違う文
          const signs = e.heavy ? c.combatText.heavySign.echo.map((x) => x.split('\n')[1]!) : N.sign[e.intent as 'bite']!;
          expect(signs.map(fill), intentLabel(c, e).action).toContain(last);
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
        const t = rows(run(s, [{ action: 'attack', target: 1 }, { action: 'attack', target: 1 }])).filter((x) => x.side === 'me' && !isNote(x.text)).map((x) => x.text);
        expect(t[0]).not.toBe(t[1]);
        expect(t.join('')).not.toMatch(/\{|undefined/);
      }
    }
  });

  it('語りを選んでも、ゲームの乱数は進まない（結果は変わらない）', () => {
    const a = fight(7);
    const b = structuredClone(a);
    b.combat!.said = { 'hit.fist': 5, 'EN01.bite.any': 2, 'EN01.sign.bite': 1 };
    b.combat!.saidHead = '{me}は';
    const x = run(a, [{ action: 'attack', target: 1 }]);
    const y = run(b, [{ action: 'attack', target: 1 }]);
    expect(y.rng).toEqual(x.rng);
    expect(y.player.hp).toBe(x.player.hp);
    expect(y.combat!.enemies).toEqual(x.combat!.enemies);
  });

  it('どの文にも「誰が」が入っている（続きの行はのぞく）', () => {
    const walk = (o: unknown, path: string): void => {
      if (typeof o === 'string') {
        if (path.endsWith('.who')) return;
        expect(/\{(me|who|enemy)\}/.test(o) || (path.includes('askBitten') && o.includes('{item}')), `${path}：${o}`).toBe(true);
      } else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) walk(v, `${path}.${k}`);
    };
    walk({ ...c.combatText, styles: undefined }, 'combat');
    for (const e of c.enemies) walk(e.narration, e.id);
  });

  it('残響に応える：相手の台詞 → 応えた → 1手目・2手目 → 相手の様子、の順。まちがいは最後まで分からない', () => {
    const s = fight(5, 'first');
    const e = s.combat!.enemies[0]!;
    const ok = rows(run(s, [{ action: 'answer', target: 1, sequence: e.answer }]));
    const text = ok.map((x) => x.text);
    expect(text[0]).toMatch(/^帰宅者「/);
    expect(text.slice(1, 4)).toEqual(['葵は、帰宅者の残響に応えた。', '1手目　「おかえり」', expect.stringMatching(/^2手目　/)]);
    expect(text).toContain('帰宅者「……ただいま」');
    expect(ok.map((x) => x.side).slice(0, 5)).toEqual(['foe', 'me', 'me', 'me', 'foe']);
    const bad = [4, 4];
    const ng = rows(run(s, [{ action: 'answer', target: 1, sequence: bad }]));
    expect(ng.map((x) => x.side).slice(0, 5)).toEqual(['foe', 'me', 'me', 'me', 'hot']);
  });

  it('同じ敵が2体いるときは、A・Bと呼び分ける', () => {
    const s = fight(4, 'normal', null, ['EN01', 'EN01']);
    const t = lines(s);
    expect(t).toContain('帰宅者A');
    expect(t).toContain('もう一人の帰宅者B');
    expect(lines(run(s, [{ action: 'guard' }]))).not.toMatch(/帰宅者[^AB]/);
  });
});
