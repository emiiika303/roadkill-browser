import { describe, expect, it } from 'vitest';
import { CONTENT as c } from '../../src/core/content';
import { newRun, step } from '../../src/core/engine';
import { Rng } from '../../src/core/rng';
import { addItem, countItem, type Ctx, neededForQuest } from '../../src/core/rules';
import { parseSave, wrapRun } from '../../src/core/save';
import type { RunState } from '../../src/core/types';

/** 模擬テスト（2026-12-22）で見つけた不具合が戻らないように確かめる */
function fullBag(): RunState {
  const s = structuredClone(step(newRun(c, 'aoi', 'aoi_a', 5), { type: 'begin' }, c));
  s.notices = [];
  s.phase = 'hub';
  s.inventory = Array.from({ length: 8 }, () => ({ itemId: 'c_food', qty: 3 }));
  return s;
}
/** サブの最後の場面で、達成になる選択肢を選んだあとの状態 */
function finishSub(questId: string): { s: RunState; reward: string | undefined }[] {
  const q = c.quests.find((x) => x.id === questId)!;
  if (!q.sub) return [];
  const sub = q.sub;
  const st = sub.stages.at(-1)!;
  const ev = c.events.find((e) => e.id === st.eventId)!;
  const out: { s: RunState; reward: string | undefined }[] = [];
  for (const [nodeId, node] of Object.entries(ev.nodes)) {
    for (const ch of node.choices) {
      if (!ch.success.effects?.some((x) => x.type === 'quest' && x.action === 'subComplete')) continue;
      const s = fullBag();
      s.quests[0] = { questId, stageId: q.stages.at(-1)!.id, sub: 'active', subStageId: st.id, done: false, endingId: null };
      s.currentQuestId = questId;
      s.phase = 'event';
      s.event = { eventId: ev.id, nodeId, hidden: {}, revealed: [], result: null, next: null, resolvedChoices: [] };
      out.push({ s: step(s, { type: 'choose', choiceId: ch.id }, c), reward: sub.rewardItemId });
    }
  }
  return out;
}

describe('大事な物', () => {
  it('持ち物がいっぱいでも、サブの依頼の報酬（本編の鍵）は必ず受け取る', () => {
    const checked = new Set<string>();
    for (const q of c.quests) {
      for (const { s, reward } of finishSub(q.id)) {
        expect(s.quests[0]!.sub, q.id).toBe('done');
        if (!reward) continue;
        expect(countItem(s, reward), `${q.id} の ${reward}`).toBe(1);
        expect(s.inventory).toHaveLength(9);
        checked.add(q.id);
      }
    }
    expect([...checked].sort()).toEqual(c.quests.filter((q) => q.sub?.rewardItemId).map((q) => q.id).sort());
  });

  it('ふつうの物は、いっぱいなら持てない。遺品は持てる', () => {
    const s = fullBag();
    const ctx: Ctx = { s, c, rng: new Rng(1), changes: [] };
    expect(addItem(ctx, 'w_crowbar', 1)).toBe(0);
    expect(addItem(ctx, 'x_charm', 1)).toBe(1);
  });

  it('依頼が終わるまでは捨てられない。終わったら捨てても預けてもよい', () => {
    const { s: at } = finishSub('q_station')[0]!;
    const s = structuredClone(at);
    s.event = null;
    s.phase = 'hub';
    const index = s.inventory.findIndex((e) => e.itemId === 'k_tunnel_key');
    expect(neededForQuest(s, c, 'k_tunnel_key')).toBe(true);
    expect(() => step(s, { type: 'dropItem', index }, c)).toThrow();
    expect(() => step(s, { type: 'deposit', index }, c)).toThrow();
    s.quests[0]!.done = true;
    expect(countItem(step(s, { type: 'dropItem', index }, c), 'k_tunnel_key')).toBe(0);
    expect(step(s, { type: 'deposit', index }, c).base.storage.map((e) => e.itemId)).toEqual(['k_tunnel_key']);
  });
});

describe('掴まれた状態', () => {
  /** 2体と戦っていて、uid 1 に掴まれている。uid 1 は体力1 */
  function held(seed: number): RunState {
    let s = fullBag();
    s.phase = 'event';
    s.rng = new Rng(seed).toState();
    const ev = c.events.find((e) => Object.values(e.nodes).some((n) => n.choices.some((x) => x.success.effects?.some((f) => f.type === 'combat' && f.enemies.length === 2 && !x.check))))!;
    const [nodeId, node] = Object.entries(ev.nodes).find(([, n]) => n.choices.some((x) => x.success.effects?.some((f) => f.type === 'combat' && f.enemies.length === 2 && !x.check)))!;
    const ch = node.choices.find((x) => x.success.effects?.some((f) => f.type === 'combat' && f.enemies.length === 2))!;
    s.currentQuestId = s.quests[0]!.questId;
    s.event = { eventId: ev.id, nodeId, hidden: {}, revealed: [], result: null, next: null, resolvedChoices: [] };
    s = step(s, { type: 'choose', choiceId: ch.id }, c);
    s = structuredClone(step(s, { type: 'continue' }, c));
    const cs = s.combat!;
    cs.restrained = true;
    cs.grabber = cs.enemies[0]!.uid;
    cs.enemies.forEach((e, i) => {
      e.hp = i === 0 ? 1 : 30;
      e.intent = 'stunned';
      e.stun = 3;
    });
    return s;
  }

  it('掴んでいる相手を倒すと、別の敵が残っていても腕が離れる', () => {
    let freed = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const s = held(seed);
      const [a, b] = s.combat!.enemies;
      const n = step(s, { type: 'combatExecute', actions: [{ action: 'attack', target: a!.uid }] }, c).combat!;
      if (n.enemies[0]!.dead) {
        expect(n.restrained).toBe(false);
        freed++;
      } else expect(n.restrained).toBe(true);
      expect(n.enemies.find((e) => e.uid === b!.uid)!.dead).toBe(false);
    }
    expect(freed).toBeGreaterThan(0);
  });
});

describe('セーブの検証', () => {
  it('計算に使う項目が欠けたセーブは、読み込まずに理由を返す', () => {
    const s = fullBag();
    expect(parseSave(JSON.parse(JSON.stringify(wrapRun(s))), c).ok).toBe(true);
    for (const k of ['equipment', 'materials', 'nextWaterAt', 'nextFoodAt', 'areaNoise', 'eventCounts', 'decoded', 'notices', 'log', 'echoKnown']) {
      const raw = JSON.parse(JSON.stringify(wrapRun(s))) as { run: Record<string, unknown> };
      delete raw.run[k];
      expect(parseSave(raw, c).ok, k).toBe(false);
    }
  });
});
