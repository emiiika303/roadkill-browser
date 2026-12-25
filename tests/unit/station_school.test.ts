import { describe, expect, it } from 'vitest';
import { startCombat } from '../../src/core/combat';
import { CONTENT } from '../../src/core/content';
import { findPath, pickQuests, step } from '../../src/core/engine';
import { Rng } from '../../src/core/rng';
import type { Ctx } from '../../src/core/rules';
import type { RunState } from '../../src/core/types';
import { shadesSeen, foundRun } from './fixtures';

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

/** 指定したクエストが入っているランを探す */
function runWith(questId: string): RunState {
  for (let seed = 1; seed < 200; seed++) {
    const s = inHub(seed);
    if (s.quests.some((q) => q.questId === questId)) return s;
  }
  throw new Error(`${questId} の入るランが見つからない`);
}

function fightWith(enemies: string[], seed = 5): RunState {
  const s = inHub(seed);
  s.locationId = 'station';
  const ctx = ctxOf(s);
  startCombat(ctx, { enemies, start: 'first' });
  s.rng = ctx.rng.toState();
  s.phase = 'combat';
  return s;
}

describe('駅前・学校（P4後半①）', () => {
  it('駅前と学校地区はふつうのエリアになり、拠点から行ける', () => {
    for (const id of ['station', 'school']) {
      const loc = c.locations.find((l) => l.id === id)!;
      expect(loc.kind).toBe('area');
      expect(loc.encounterPool.length).toBeGreaterThan(0);
      expect(findPath(c, 'base', id)).not.toBeNull();
      expect(c.events.filter((e) => e.kind === 'random' && e.area === id).length).toBeGreaterThanOrEqual(6);
    }
  });

  it('同じ部品のクエストが2本になり、どちらも選ばれる', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 80; seed++) for (const id of pickQuests(c, new Rng(seed), 'none')) seen.add(id);
    for (const id of ['q_hospital', 'q_station', 'q_delivery', 'q_school']) expect(seen).toContain(id);
  });

  it('ゆきえの母親は、ゆきえの家の2か所の戦闘だけに出る。「ただいま」「名札、つけて」で止まる', () => {
    const fights = c.events.flatMap((e) => Object.entries(e.nodes).flatMap(([node, n]) => n.choices.flatMap((ch) => (JSON.stringify(ch).includes('"EN17"') ? [`${e.id}/${node}/${ch.id}`] : []))));
    expect(fights).toEqual(['ev_q_sch_b1/door/back', 'ev_q_sch_b1/door/push']);
    expect(JSON.stringify([c.locations, c.raid, c.companions])).not.toContain('EN17');
    expect(c.enemies.find((e) => e.id === 'EN17')!.areas).toEqual([]);
    let s = fightWith(['EN17']);
    const e = s.combat!.enemies[0]!;
    expect(e.answer).toEqual([0, 1]);
    s = step(s, { type: 'combatExecute', actions: [{ action: 'answer', target: e.uid, sequence: [0, 1] }] }, c);
    expect(s.combat!.enemies[0]!.calm).toBe(true);
    expect(s.combat!.roundLog.join('\n')).toContain('「……おかえり。ごはん、もうすぐよ」');
  });

  it('生徒は、もう1体いっしょに現れることがある', () => {
    let pairs = 0;
    let singles = 0;
    for (let seed = 1; seed <= 200 && pairs + singles < 40; seed++) {
      let s = inHub(seed);
      s.locationId = 'school';
      s.phase = 'area';
      s.eventCounts = shadesSeen('school');
      s = step(s, { type: 'explore', careful: false }, c);
      const ids = s.combat?.enemies.map((e) => e.enemyId) ?? [];
      if (ids[0] !== 'EN05') continue;
      if (ids.length === 2) pairs++;
      else singles++;
    }
    expect(pairs).toBeGreaterThan(0);
    expect(singles).toBeGreaterThan(0);
  });

  it('叫び手は毎ラウンド騒音+2。狙って当てると叫びが止まる', () => {
    let s = fightWith(['EN11']);
    // 先制のラウンドは動けないので叫ばない
    s = step(s, { type: 'combatExecute', actions: [{ action: 'guard' }] }, c);
    expect(s.combat!.noise).toBe(0);
    const before = s.combat!.noise;
    s = step(s, { type: 'combatExecute', actions: [{ action: 'guard' }] }, c);
    if (!s.combat!.over && s.combat!.enemies[0]!.intent !== 'stunned') {
      expect(s.combat!.noise).toBeGreaterThanOrEqual(before + 1);
      expect(s.combat!.roundLog.some((t) => t.includes('叫び声'))).toBe(true);
    }
    // 狙って当てるまで試す
    let silenced = false;
    for (let seed = 1; seed < 60 && !silenced; seed++) {
      let t = fightWith(['EN11'], seed);
      t.player.hp = 99;
      const uid = t.combat!.enemies[0]!.uid;
      t = step(t, { type: 'combatExecute', actions: [{ action: 'aim' }, { action: 'attack', target: uid }] }, c);
      const e = t.combat!.enemies[0]!;
      if (!e.silenced || e.dead) continue;
      silenced = true;
      expect(t.combat!.roundLog.some((x) => x.includes('喉を打った'))).toBe(true);
      const n = t.combat!.noise;
      if (!t.combat!.over) {
        t = step(t, { type: 'combatExecute', actions: [{ action: 'guard' }] }, c);
        expect(t.combat!.roundLog.some((x) => x.includes('叫び声'))).toBe(false);
        expect(t.combat!.noise).toBeLessThanOrEqual(n + 1);
      }
    }
    expect(silenced).toBe(true);
  });

  it('駅前：地下通路の鍵があれば、群れと戦わずに特殊な結末になる', () => {
    let s = runWith('q_station');
    const qs = s.quests.find((q) => q.questId === 'q_station')!;
    qs.stageId = 't3';
    s.inventory.push({ itemId: 'k_tunnel_key', qty: 1 });
    s = step(s, { type: 'questDepart', questId: 'q_station', stageId: 't3' }, c);
    if (s.phase === 'combat') {
      s.combat!.over = 'fled';
      s = step(s, { type: 'continue' }, c);
    }
    expect(s.event?.eventId).toBe('ev_q_sta_3');
    s = step(s, { type: 'choose', choiceId: 'go' }, c);
    s = step(s, { type: 'choose', choiceId: 'tunnel' }, c);
    const done = s.quests.find((q) => q.questId === 'q_station')!;
    expect(done.done).toBe(true);
    expect(done.endingId).toBe('special');
    expect(s.parts).toContain('battery');
  });
});
