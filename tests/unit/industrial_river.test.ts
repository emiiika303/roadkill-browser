import { describe, expect, it } from 'vitest';
import { actionAp, startCombat } from '../../src/core/combat';
import { CONTENT } from '../../src/core/content';
import { findPath, newRun, pickQuests, step } from '../../src/core/engine';
import { Rng } from '../../src/core/rng';
import { NO_SAMPLE_CONTENT } from './fixtures';
import type { Ctx } from '../../src/core/rules';
import type { RunState } from '../../src/core/types';

const c = CONTENT;

function ctxOf(s: RunState): Ctx {
  return { s, c, rng: Rng.fromState(s.rng), changes: [] };
}

function inHub(seed = 1): RunState {
  let s = newRun(NO_SAMPLE_CONTENT, 'aoi', 'aoi_a', seed);
  s = step(s, { type: 'begin' }, c);
  s = step(s, { type: 'ackNotice' }, c);
  return s;
}

function runWith(questId: string): RunState {
  for (let seed = 1; seed < 300; seed++) {
    const s = inHub(seed);
    if (s.quests.some((q) => q.questId === questId)) return s;
  }
  throw new Error(`${questId} の入るランが見つからない`);
}

/** クエストの最後の段階の場面を開き、主の前まで進める */
function atBoss(questId: string, stageId: string, prepare: (s: RunState) => void): RunState {
  let s = runWith(questId);
  s.quests.find((q) => q.questId === questId)!.stageId = stageId;
  s.player.hp = 999;
  s.player.hpMax = 999;
  prepare(s);
  s = step(s, { type: 'questDepart', questId, stageId }, c);
  if (s.phase === 'combat') {
    s.combat!.over = 'fled';
    s = step(s, { type: 'continue' }, c);
  }
  return step(s, { type: 'choose', choiceId: 'go' }, c);
}

function choose(s: RunState, id: string): RunState {
  let r = step(s, { type: 'choose', choiceId: id }, c);
  // 結果の文のあとに戦闘が始まる
  if (r.phase === 'event') r = step(r, { type: 'continue' }, c);
  return r;
}

describe('工業地帯・河川（P4後半②）', () => {
  it('工業地帯と河川・郊外はふつうのエリアになり、拠点から行ける', () => {
    for (const id of ['industrial', 'river']) {
      const loc = c.locations.find((l) => l.id === id)!;
      expect(loc.kind).toBe('area');
      expect(loc.encounterPool.length).toBeGreaterThan(0);
      expect(findPath(c, 'base', id)).not.toBeNull();
      expect(c.events.filter((e) => e.kind === 'random' && e.area === id).length).toBeGreaterThanOrEqual(6);
    }
    expect(c.locations.filter((l) => l.kind === 'area')).toHaveLength(8);
  });

  it('クエストは10本で、部品ごとに2本ずつ。どれも選ばれる', () => {
    expect(c.quests.filter((q) => !q.calamity)).toHaveLength(10);
    for (const p of c.parts) expect(c.quests.filter((q) => q.partId === p.id && !q.calamity).length).toBe(2);
    const seen = new Set<string>();
    for (let seed = 1; seed <= 120; seed++) for (const id of pickQuests(NO_SAMPLE_CONTENT, new Rng(seed), 'none')) seen.add(id);
    for (const q of c.quests.filter((x) => !x.calamity)) expect(seen).toContain(q.id);
  });

  it('特注の大型レンチは重い武器だが、強攻撃は5AP（ふつうの重い武器は7AP）', () => {
    const s = inHub();
    s.equipment.weapon = { itemId: 'w_iron_pipe', qty: 1, durability: 10 };
    expect(actionAp(s, c, 'strong')).toBe(7);
    s.equipment.weapon = { itemId: 'w_big_wrench', qty: 1, durability: 10 };
    expect(actionAp(s, c, 'attack')).toBe(5);
    expect(actionAp(s, c, 'strong')).toBe(5);
  });

  it('工場：野口のレンチがあれば、工場長は先制・解読済みで止まる', () => {
    let s = atBoss('q_factory', 'f3', (r) => r.inventory.push({ itemId: 'w_big_wrench', qty: 1, durability: 30 }));
    expect(s.event?.eventId).toBe('ev_q_fac_3');
    s = choose(s, 'wrench');
    expect(s.combat?.enemies[0]?.enemyId).toBe('BOSS_FOREMAN');
    expect(s.combat?.enemies[0]?.decoded).toBe(true);
    expect(s.combat?.onWin).toBe('won_a');
  });

  it('河川：水門を閉めていれば、分断された群れ（半分）とだけ戦う', () => {
    let s = atBoss('q_river', 'v3', (r) => {
      r.flags['riv_sluice'] = true;
    });
    expect(s.event?.eventId).toBe('ev_q_riv_3');
    s = choose(s, 'split');
    expect(s.combat?.enemies.map((e) => e.enemyId)).toEqual(['BOSS_LEVEE_HALF']);
    expect(s.combat?.onWin).toBe('won_a');
  });

  it('住宅街：家族写真があれば、父親は先制・解読済みで止まる', () => {
    let s = atBoss('q_father', 'd3', (r) => r.inventory.push({ itemId: 'k_photo', qty: 1 }));
    expect(s.event?.eventId).toBe('ev_q_fat_3');
    s = choose(s, 'photo');
    expect(s.combat?.enemies[0]?.enemyId).toBe('BOSS_FATHER');
    expect(s.combat?.enemies[0]?.decoded).toBe(true);
  });

  it('巨体と消防士の体力は、重い武器の強攻撃で一撃の範囲（12以下）', () => {
    for (const id of ['EN08', 'EN12', 'EN16']) expect(c.enemies.find((e) => e.id === id)!.hp).toBeLessThanOrEqual(12);
    // 戦闘を始められる
    const s = inHub();
    const ctx = ctxOf(s);
    startCombat(ctx, { enemies: ['EN12', 'EN08'], start: 'normal' });
    expect(s.combat?.enemies).toHaveLength(2);
  });
});
