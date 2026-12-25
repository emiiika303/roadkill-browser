/** 活路を街で見つける仕組みと、部品を手に入れた時・探索の絶望値（GDD C73） */
import { describe, expect, it } from 'vitest';
import { byId, CONTENT as c } from '../../src/core/content';
import { applyEffect, availableQuestStages, EXPLORE_DESPAIR, exploreDespair, newRun, QUEST_DESPAIR, questState, step, travelCost, visibleChoices } from '../../src/core/engine';
import { activeLead, callOf, FIRST_LEAD_AREAS, openLeads, questFound } from '../../src/core/leads';
import { Rng } from '../../src/core/rng';
import { parseSave, wrapRun } from '../../src/core/save';
import type { QuestEndingId, RunState } from '../../src/core/types';

const start = (seed: number): RunState => newRun(c, 'aoi', 'aoi_a', seed);
const areaOf = (id: string): string => byId(c.quests, id).area;
/** その場所に立って、探索できる状態にする（途中の出来事や戦闘は、片づいたことにする） */
const standIn = (s: RunState, area: string): RunState => {
  const x = structuredClone(s);
  Object.assign(x, { phase: 'area', locationId: area, event: null, combat: null, notices: [], lastResult: null, arriving: null, despair: 10 });
  delete x.pendingOmen;
  Object.assign(x.player, { hp: 20, mind: 20, pendingLevelUps: 0 });
  return x;
};
const explore = (s: RunState): RunState => step(s, { type: 'explore' }, c);
const isCall = (s: RunState): boolean => !!s.event && byId(c.events, s.event.eventId).kind === 'call';
/** その活路だけが、あと1回で見つかる状態 */
const about = (questId: string, at: number, seed = 1): RunState => {
  for (; ; seed++) {
    const s = start(seed);
    if (!s.quests.some((q) => q.questId === questId)) continue;
    for (const q of s.quests) if (q.questId !== questId) delete q.lead;
    questState(s, questId).lead = { at, count: 0, order: 1 };
    return standIn(s, areaOf(questId));
  }
};

describe('何回目で見つかるか', () => {
  it('周の始めにシードだけで決まる。1〜3回目で、近い場所の1本は必ず1回目', () => {
    const seen = new Set<number>();
    for (let seed = 1; seed <= 400; seed++) {
      const s = start(seed);
      expect(start(seed).quests).toEqual(s.quests);
      expect(openLeads(s)).toHaveLength(5);
      for (const q of s.quests) {
        expect([1, 2, 3]).toContain(q.lead!.at);
        seen.add(q.lead!.at);
      }
      // 最初の1本：1番目に数えられて、1回目で見つかる
      const first = openLeads(s)[0]!;
      expect(FIRST_LEAD_AREAS).toContain(areaOf(first.questId));
      expect(first.lead!.at).toBe(1);
      expect(activeLead(s, c, areaOf(first.questId))).toBe(first);
    }
    expect(seen.size).toBe(3);
  });

  it('5本とも、街が壊れていても、必ず決まった回数で見つかる', () => {
    let twice = 0;
    for (let seed = 1; seed <= 150; seed++) {
      let s = start(seed);
      const rng = new Rng(seed);
      s.worldChanges = c.worldChanges.map((w) => w.id).filter(() => rng.next() < 0.6);
      const areas = s.quests.map((q) => areaOf(q.questId));
      if (new Set(areas).size < 5) twice++;
      for (const area of new Set(areas))
        while (activeLead(s, c, area)) {
          const want = structuredClone(activeLead(s, c, area)!);
          for (let i = 1; i <= want.lead!.at; i++) {
            s = explore(standIn(s, area));
            expect(isCall(s), `seed ${seed} ${want.questId} ${i}回目`).toBe(i === want.lead!.at);
          }
          // 同じ場所に2本あっても、順番どおり1本ずつ
          expect(s.event!.eventId).toBe(callOf(c, want.questId).id);
          expect(questFound(questState(s, want.questId))).toBe(true);
        }
      expect(openLeads(s)).toEqual([]);
      expect(availableQuestStages(s, c).filter((x) => !x.sub)).toHaveLength(5);
    }
    expect(twice).toBeGreaterThan(10);
  });

  it('どの崩壊がいくつ重なっても、どの場所からでも、活路のある場所へ行ける', () => {
    const ids = c.worldChanges.map((w) => w.id);
    const areas = [...new Set(c.quests.flatMap((q) => [q.area, ...q.stages.map((x) => x.area), ...(q.sub?.stages.map((x) => x.area) ?? [])]))];
    const s = start(1);
    for (let bits = 0; bits < 1 << ids.length; bits++) {
      s.worldChanges = ids.filter((_, i) => bits & (1 << i));
      for (const from of c.locations) {
        s.locationId = from.id;
        for (const to of areas) if (to !== from.id) expect(travelCost(s, c, to), `${s.worldChanges.join()} ${from.id}→${to}`).not.toBeNull();
      }
    }
  });

  it('移動だけでは数えない', () => {
    const s = standIn(about('q_garage', 2), 'base');
    s.phase = 'hub';
    const t = step(s, { type: 'travel', to: 'residential' }, c);
    expect(questState(t, 'q_garage').lead!.count).toBe(0);
  });
});

describe('前ぶれと発生の場面', () => {
  it('3回目に見つかるなら、1回目に前ぶれ1、2回目に前ぶれ2。出来事や戦闘になったら、片づいてから出る', () => {
    const omens = callOf(c, 'q_garage').omens!;
    let late = 0;
    let now = 0;
    for (let seed = 1; seed <= 60; seed++) {
      let s = about('q_garage', 3, seed);
      for (const i of [0, 1] as const) {
        s = explore(standIn(s, 'residential'));
        if (s.phase === 'area') {
          now++;
          expect(s.lastResult!.text.endsWith(omens[i])).toBe(true);
          continue;
        }
        late++;
        expect(s.pendingOmen).toEqual({ questId: 'q_garage', index: i });
        expect(JSON.stringify(s)).not.toContain(JSON.stringify(omens[i]).slice(1, -1));
        // 片づいて、探索の画面に戻る（戦闘が終わったことにする）
        const x = structuredClone(s);
        Object.assign(x, { phase: 'notice', event: null, combat: null, notices: [{ title: 't', text: 't', changes: [] }] });
        x.player.pendingLevelUps = 0;
        s = step(x, { type: 'ackNotice' }, c);
        expect(s.phase).toBe('area');
        expect(s.lastResult!.text.endsWith(omens[i])).toBe(true);
        expect(s.pendingOmen).toBeUndefined();
      }
      expect(isCall(explore(standIn(s, 'residential')))).toBe(true);
    }
    expect(late).toBeGreaterThan(10);
    expect(now).toBeGreaterThan(0);
  });

  it('1回目で見つかるなら、前ぶれはない。「このまま向かう」も「場所だけ覚えておく」も、時間と絶望値はかからない', () => {
    for (const q of c.quests) {
      const found = explore(about(q.id, 1));
      expect(isCall(found)).toBe(true);
      expect(found.clock).toBe(about(q.id, 1).clock + 30);
      expect(visibleChoices(found, c).map((x) => x.label)).toEqual(['このまま向かう', '場所だけ覚えておく']);
      const news = `活路を見つけた：${byId(c.parts, q.partId).name}「${q.title}」`;

      const stay = step(found, { type: 'choose', choiceId: 'remember' }, c);
      expect(stay).toMatchObject({ phase: 'area', locationId: q.area, clock: found.clock, despair: found.despair, event: null });
      // 探索で見つけた物があれば、知らせのあとに足される
      expect(stay.lastResult!.changes[0]).toBe(news);
      expect(stay.lastResult!.changes.length > 1).toBe(found.pendingFinds !== undefined);
      expect(availableQuestStages(stay, c).some((x) => x.questId === q.id)).toBe(true);

      const told = step(found, { type: 'choose', choiceId: 'go' }, c);
      expect(told.event!.result!.changes).toEqual([news]);
      const go = step(told, { type: 'continue' }, c);
      expect(go.event!.eventId).toBe(q.stages[0]!.eventId);
      expect(go).toMatchObject({ currentQuestId: q.id, clock: found.clock, despair: found.despair });
    }
  });

  it('見つけるまでは、向かう先に出ない。サブも出ない', () => {
    const s = start(1);
    expect(availableQuestStages(s, c)).toEqual([]);
    questState(s, s.quests[0]!.questId).sub = 'active';
    expect(availableQuestStages(s, c)).toEqual([]);
  });

  it('始めに、災厄の知らせの次に手帳を見せる', () => {
    const s = step(start(1), { type: 'begin' }, c);
    expect(s.notices.map((n) => n.view)).toEqual([undefined, 'notebook']);
    expect(step(step(s, { type: 'ackNotice' }, c), { type: 'ackNotice' }, c).phase).toBe('hub');
  });
});

describe('絶望値（C73）', () => {
  it('探索で上がる量は、街の崩壊の数で決まる：2・3・4・5・6・6', () => {
    expect(EXPLORE_DESPAIR).toEqual([2, 3, 4, 5, 6, 6]);
    for (let n = 0; n <= c.worldChanges.length; n++) {
      const s = about('q_garage', 1);
      s.worldChanges = c.worldChanges.slice(0, n).map((w) => w.id);
      expect(exploreDespair(s)).toBe([2, 3, 4, 5, 6, 6][Math.min(n, 5)]);
      expect(explore(s).despair).toBe(s.despair + exploreDespair(s));
    }
  });

  it('部品を手に入れると A−5・B−3・C−1 だけ動く。上限の40に数えず、上限でも下がる。上がる表示はどこにも出ない', () => {
    expect(QUEST_DESPAIR).toEqual({ special: -5, normal: -3, cost: -1 });
    for (const q of c.quests)
      for (const ending of ['special', 'normal', 'cost'] as QuestEndingId[]) {
        const s = about(q.id, 1);
        Object.assign(s, { currentQuestId: q.id, despair: 50, despairReductionTotal: 40 });
        s.calamityId = q.calamity ?? s.calamityId;
        const ctx = { s, c, rng: Rng.fromState(s.rng), changes: [] as string[] };
        applyEffect(ctx, { type: 'quest', action: 'complete', ending });
        expect(s.despair, `${q.id} ${ending}`).toBe(50 + QUEST_DESPAIR[ending]);
        expect(s.despairReductionTotal).toBe(40);
        expect(s.worldChanges).toHaveLength(1);
        const shown = [...s.notices.flatMap((n) => [n.text, ...n.changes]), ...ctx.changes];
        expect(shown.filter((x) => /絶望値[+＋]/.test(x))).toEqual([]);
        expect(s.notices.find((n) => n.title.startsWith('街の崩壊'))!.text).toContain('探索で上がる絶望値が＋3になった');
      }
  });
});

describe('セーブ', () => {
  it('途中まで数えた回数も、そのまま残る', () => {
    const s = explore(about('q_garage', 3));
    const r = parseSave(JSON.parse(JSON.stringify(wrapRun(s))), c);
    expect(r.ok && r.save.run).toEqual(s);
  });

  it('前の版のセーブ（見つける仕組みがない）は、5本とも見つけたあととして遊べる', () => {
    const raw = JSON.parse(JSON.stringify(wrapRun(standIn(start(3), 'residential'))));
    for (const q of raw.run.quests) delete q.lead;
    const r = parseSave(raw, c);
    if (!r.ok) throw new Error(r.reason);
    expect(availableQuestStages(r.save.run, c).filter((x) => !x.sub)).toHaveLength(5);
    expect(() => explore(r.save.run)).not.toThrow();
  });

  it('数え方が壊れたセーブは読まない', () => {
    for (const bad of [{}, { at: 1, count: 'x', order: 1 }, null]) {
      const raw = JSON.parse(JSON.stringify(wrapRun(start(3))));
      raw.run.quests[0].lead = bad;
      expect(parseSave(raw, c).ok).toBe(false);
    }
    const raw = JSON.parse(JSON.stringify(wrapRun(start(3))));
    raw.run.pendingOmen = { questId: 'q_none', index: 0 };
    expect(parseSave(raw, c).ok).toBe(false);
  });
});
