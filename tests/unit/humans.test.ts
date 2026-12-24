import { describe, expect, it } from 'vitest';
import { canReserve, executeRound, HUMAN_KILL_DESPAIR, HUMAN_KILL_MIND, startCombat } from '../../src/core/combat';
import { CONTENT } from '../../src/core/content';
import { eventWeight, step } from '../../src/core/engine';
import { Rng } from '../../src/core/rng';
import type { Ctx } from '../../src/core/rules';
import type { RunState } from '../../src/core/types';
import { foundRun } from './fixtures';

const c = CONTENT;

function ctxOf(s: RunState): Ctx {
  return { s, c, rng: Rng.fromState(s.rng), changes: [] };
}

function inHub(seed = 1): RunState {
  let s = foundRun(c, 'aoi', 'aoi_a', seed);
  s = step(s, { type: 'begin' }, c);
  s = step(s, { type: 'ackNotice' }, c);
  return s;
}

/** 人間1体と戦う状態を作る */
function fight(enemyId: string, seed: number, prepare: (s: RunState) => void = () => {}): { s: RunState; ctx: Ctx } {
  const s = inHub(seed);
  s.player.hp = 999;
  s.player.hpMax = 999;
  prepare(s);
  const ctx = ctxOf(s);
  startCombat(ctx, { enemies: [enemyId], start: 'first' });
  return { s, ctx };
}

function runWith(questId: string): RunState {
  for (let seed = 1; seed < 300; seed++) {
    const s = inHub(seed);
    if (s.quests.some((q) => q.questId === questId)) return s;
  }
  throw new Error(`${questId} の入るランが見つからない`);
}

/** 「最後の給油」の店長の場面を開く */
function atLeader(prepare: (s: RunState) => void = () => {}): RunState {
  let s = runWith('q_gas');
  s.quests.find((q) => q.questId === 'q_gas')!.stageId = 'f3';
  s.player.hp = 999;
  s.player.hpMax = 999;
  prepare(s);
  s = step(s, { type: 'questDepart', questId: 'q_gas', stageId: 'f3' }, c);
  if (s.phase === 'combat') {
    s.combat!.over = 'fled';
    s = step(s, { type: 'continue' }, c);
  }
  return s;
}

function choose(s: RunState, id: string): RunState {
  let r = step(s, { type: 'choose', choiceId: id }, c);
  if (r.phase === 'event' && r.event?.result) r = step(r, { type: 'continue' }, c);
  return r;
}

describe('人間の敵（P4後半③）', () => {
  it('人間の敵は残響を持たず、説得の設定を持つ', () => {
    const humans = c.enemies.filter((e) => e.lineage === 'human');
    expect(humans.map((e) => e.id).sort()).toEqual(['BOSS_HU_LEADER', 'HU01', 'HU02', 'HU03']);
    for (const e of humans) {
      expect(e.echo).toBeUndefined();
      expect(e.human?.talkDifficulty).toBeGreaterThan(0);
    }
  });

  it('人間には観察・応えるが使えず、エコーズには話しかけられない', () => {
    const { s } = fight('HU01', 1);
    const uid = s.combat!.enemies[0]!.uid;
    expect(canReserve(s, c, [], { action: 'observe', target: uid }).ok).toBe(false);
    expect(canReserve(s, c, [], { action: 'talk', target: uid }).ok).toBe(true);
    const e = fight('EN01', 1).s;
    expect(canReserve(e, c, [], { action: 'talk', target: e.combat!.enemies[0]!.uid }).ok).toBe(false);
  });

  it('給油所のリーダーは、体力が半分を切るまで話を聞かない', () => {
    const { s } = fight('BOSS_HU_LEADER', 1);
    const leader = s.combat!.enemies[0]!;
    expect(canReserve(s, c, [], { action: 'talk', target: leader.uid }).ok).toBe(false);
    leader.hp = 8;
    expect(canReserve(s, c, [], { action: 'talk', target: leader.uid }).ok).toBe(true);
  });

  it('話して退かせると、罰はなく経験値は入る', () => {
    for (let seed = 1; seed < 40; seed++) {
      const { s, ctx } = fight('HU01', seed, (r) => {
        r.player.stats.CHA = 30;
      });
      const before = { mind: s.player.mind, despair: s.despair, xp: s.player.xp, kills: s.stats.kills };
      executeRound(ctx, [{ action: 'talk', target: s.combat!.enemies[0]!.uid }]);
      if (!s.combat!.enemies[0]!.gone) continue;
      expect(s.combat!.over).toBe('win');
      expect(s.player.mind).toBe(before.mind);
      expect(s.despair).toBe(before.despair);
      expect(s.stats.kills).toBe(before.kills);
      expect(s.player.xp).toBeGreaterThan(before.xp);
      return;
    }
    throw new Error('説得が一度も成功しなかった');
  });

  it('人を殺すと、精神力−2・絶望値+2', () => {
    for (let seed = 1; seed < 60; seed++) {
      const { s, ctx } = fight('HU02', seed, (r) => {
        r.player.stats.STR = 30;
        r.player.mind = 8;
      });
      s.combat!.enemies[0]!.hp = 1;
      const before = { mind: s.player.mind, despair: s.despair };
      executeRound(ctx, [{ action: 'attack', target: s.combat!.enemies[0]!.uid }]);
      const e = s.combat!.enemies[0]!;
      if (!e.dead || e.gone) continue;
      expect(s.player.mind).toBe(before.mind - HUMAN_KILL_MIND);
      expect(s.despair).toBe(before.despair + HUMAN_KILL_DESPAIR);
      return;
    }
    throw new Error('一度も倒せなかった');
  });

  it('追い詰められた人間は逃げ出す（倒したことにはならない）', () => {
    for (let seed = 1; seed < 40; seed++) {
      const { s, ctx } = fight('HU01', seed);
      s.combat!.enemies[0]!.hp = 3;
      executeRound(ctx, [{ action: 'guard' }]);
      const e = s.combat!.enemies[0]!;
      if (!e.gone) continue;
      expect(s.stats.kills).toBe(0);
      expect(s.combat!.over).toBe('win');
      return;
    }
    throw new Error('一度も逃げなかった');
  });

  it('人間は噛まないので、何度殴られても感染しない', () => {
    const { s, ctx } = fight('HU01', 3);
    for (let i = 0; i < 25 && !s.combat!.over; i++) {
      s.combat!.restrained = false;
      executeRound(ctx, [{ action: 'guard' }]);
    }
    expect(s.player.infection).toBeNull();
    expect(s.player.hp).toBeLessThan(999);
  });

  it('略奪者に掴まれると、素材を1つ奪われる', () => {
    for (let seed = 1; seed < 80; seed++) {
      const { s, ctx } = fight('HU01', seed, (r) => {
        r.materials = { metal: 5 };
        r.player.stats.STR = -20;
        r.player.stats.AGI = -20;
      });
      s.combat!.enemies[0]!.intent = 'grab';
      executeRound(ctx, [{ action: 'aim' }]);
      if (!s.combat!.restrained) continue;
      expect(s.materials['metal']).toBe(4);
      return;
    }
    throw new Error('一度も掴まれなかった');
  });

  it('人間のイベントは、警察機能の崩壊（WC08）で2倍出やすい', () => {
    const s = inHub();
    const ev = c.events.find((e) => e.id === 'ev_hu_checkpoint')!;
    s.worldChanges = s.worldChanges.filter((x) => x !== 'WC08');
    const base = eventWeight(s, c, ev, false);
    s.worldChanges.push('WC08');
    expect(eventWeight(s, c, ev, false)).toBe(base * 2);
    expect(c.events.filter((e) => e.boost).length).toBe(6);
  });

  it('最後の給油：翔太を救えば、男たちと並んで群れ（体力14）と戦う', () => {
    let s = atLeader((r) => {
      r.flags['gas_saved'] = true;
    });
    expect(s.event?.eventId).toBe('ev_q_gas_3');
    s = choose(s, 'shota');
    expect(s.combat?.enemies.map((e) => e.enemyId)).toEqual(['BOSS_SWARM_HALF']);
    expect(c.enemies.find((e) => e.id === 'BOSS_SWARM_HALF')!.hp).toBe(14);
    expect(s.combat?.onWin).toBe('won_a');
  });

  it('最後の給油：店長と戦う。説得して退かせると、燃料を渡してもらう場面になる', () => {
    let s = atLeader();
    s = choose(s, 'fight');
    expect(s.combat?.enemies[0]?.enemyId).toBe('BOSS_HU_LEADER');
    expect(s.combat?.onWin).toBe('won');
    // 説得で退かせたことにして、勝利後の場面へ
    s.flags['talked_BOSS_HU_LEADER'] = true;
    for (const e of s.combat!.enemies) {
      e.dead = true;
      e.gone = true;
    }
    s.combat!.over = 'win';
    s = step(s, { type: 'continue' }, c);
    expect(s.event?.nodeId).toBe('won');
    const ids = (s.event ? c.events.find((e) => e.id === s.event!.eventId)!.nodes['won']!.choices : []).map((x) => x.id);
    expect(ids).toEqual(['given', 'take']);
    s = choose(s, 'given');
    expect(s.quests.find((q) => q.questId === 'q_gas')?.endingId).toBe('normal');
  });

  it('最後の給油：夜に盗むと、スタンドの男たちに恨まれる', () => {
    const grudge = c.events.find((e) => e.id === 'ev_hu_grudge')!;
    expect(grudge.conditions).toEqual([{ type: 'flag', key: 'gas_grudge', value: true }]);
    for (let seed = 1; seed < 40; seed++) {
      let s = atLeader((r) => {
        r.player.stats.AGI = 30;
      });
      s.rng = new Rng(seed).toState();
      s = choose(s, 'steal');
      if (s.phase === 'combat') continue;
      expect(s.flags['gas_grudge']).toBe(true);
      expect(s.quests.find((q) => q.questId === 'q_gas')?.endingId).toBe('cost');
      return;
    }
    throw new Error('一度も盗めなかった');
  });
});
