/** 「閉ざされたガレージ」（謎を解く依頼）：真相・手がかり・行き先・結末 */
import { describe, expect, it } from 'vitest';
import { CONTENT as c } from '../../src/core/content';
import { availableQuestStages, questState, step, visibleChoices } from '../../src/core/engine';
import { clueNotes, hasClue, offeredSpots, searchesLeft, truthOf } from '../../src/core/mystery';
import { countItem, neededForQuest } from '../../src/core/rules';
import { parseSave, wrapRun } from '../../src/core/save';
import { epilogueOf, shownPages } from '../../src/core/story';
import type { RunState } from '../../src/core/types';
import { atShade, passShade, foundRun } from './fixtures';

const Q = 'q_garage';
const QUEST = c.quests.find((q) => q.id === Q)!;
const M = QUEST.mystery!;
const TRUTHS = M.truths.map((t) => t.id);

function hub(seed: number, ch = 'aoi'): RunState {
  let s = step(foundRun(c, ch, `${ch}_a`, seed), { type: 'begin' }, c);
  while (s.phase === 'notice') s = step(s, { type: 'ackNotice' }, c);
  s = structuredClone(s);
  s.player.hp = s.player.hpMax = 999;
  s.player.mind = s.player.mindMax = 999;
  // 抽選で外れたときは、同じ部品の枠と入れかえる
  if (!s.quests.some((x) => x.questId === Q)) {
    const at = s.quests.findIndex((x) => c.quests.find((y) => y.id === x.questId)!.partId === QUEST.partId);
    s.quests[at] = { questId: Q, stageId: QUEST.stages[0]!.id, sub: 'hidden', subStageId: null, done: false, endingId: null };
  }
  return s;
}
const seedOf = (truth: string, from = 1): number => {
  for (let seed = from; ; seed++) if (truthOf(foundRun(c, 'aoi', 'aoi_a', seed), c, Q)?.id === truth) return seed;
};

/** 戦闘は勝ったことにして、結果の文を読み進め、選択肢の出るところ（か場面の外）まで進める */
function settle(s0: RunState): RunState {
  let s = s0;
  for (let i = 0; i < 20; i++) {
    if (s.phase === 'combat') {
      s = structuredClone(s);
      s.combat!.over = 'win';
      s = step(s, { type: 'continue' }, c);
    } else if (s.phase === 'event' && s.event?.result) s = step(s, { type: 'continue' }, c);
    else if (atShade(s)) s = passShade(s);
    else return s;
  }
  throw new Error('進まない');
}
const choose = (s: RunState, id: string): RunState => settle(step(s, { type: 'choose', choiceId: id }, c));
/** 街の崩壊の知らせが出ていたら閉じる */
function ack(s0: RunState): RunState {
  let s = s0;
  while (s.phase === 'notice') s = step(s, { type: 'ackNotice' }, c);
  return s;
}
/** 途中の戦い（難しさの見直し）を、判定のない道で越える */
function pass(s0: RunState): RunState {
  let s = s0;
  const at = s.event?.eventId;
  for (let i = 0; i < 6 && s.event && s.event.eventId === at && s.event.nodeId !== 'start'; i++) s = choose(s, visibleChoices(s, c).find((x) => x.kind === 'auto')!.id);
  return s;
}
const depart = (s: RunState, stageId: string): RunState => settle(step(ack(s), { type: 'questDepart', questId: Q, stageId }, c));
const ids = (s: RunState): string[] => visibleChoices(s, c).map((x) => x.id);
const stages = (s: RunState): string[] => availableQuestStages(s, c).filter((x) => x.questId === Q).map((x) => x.stage.id);

/** 家を調べ終わって、外に出たところ */
function searched(seed: number): RunState {
  let s = pass(choose(depart(hub(seed), 'a1'), 'backdoor'));
  s = choose(s, 'look');
  while (s.event?.nodeId === 'search') {
    s = choose(s, ids(s)[0]!);
    s = choose(s, ids(s).includes('more') ? 'more' : 'out');
  }
  return choose(s, 'go');
}
/** 寄り道を、いちばん上の判定なしの選択肢で最後まで進める */
function visit(s0: RunState, stageId: string): RunState {
  let s = depart(s0, stageId);
  for (let i = 0; i < 20 && s.phase === 'event'; i++) s = choose(s, visibleChoices(s, c).find((x) => x.kind === 'auto')!.id);
  return s;
}

describe('周回ごとの真相と、調べられる場所', () => {
  it('真相は3つともほぼ同じ割合で出て、乱数もセーブも使わない', () => {
    const n: Record<string, number> = {};
    for (let seed = 1; seed <= 3000; seed++) {
      const s = { ...newRunCache, seed } as RunState;
      const id = truthOf(s, c, Q)!.id;
      n[id] = (n[id] ?? 0) + 1;
    }
    for (const id of TRUTHS) expect(n[id], id).toBeGreaterThan(850);
    const s = hub(3);
    const was = JSON.stringify(s);
    truthOf(s, c, Q);
    offeredSpots(s, c, Q);
    clueNotes(s, c, Q);
    expect(JSON.stringify(s)).toBe(was);
  });
  it('4か所が出て、電話のそばは必ず入る。組み合わせは毎回変わる', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 200; seed++) {
      const spots = offeredSpots({ ...newRunCache, seed } as RunState, c, Q);
      expect(spots).toHaveLength(4);
      expect(spots).toContain('phone');
      seen.add(spots.join());
    }
    expect(seen.size).toBe(4);
  });
  it('調べられるのは3か所まで。そのあとは「ここまでにする」だけになる', () => {
    let s = choose(pass(choose(depart(hub(5), 'a1'), 'backdoor')), 'look');
    expect(ids(s)).toHaveLength(5);
    const t0 = s.clock;
    for (let i = 0; i < 3; i++) {
      s = choose(s, ids(s)[0]!);
      expect(ids(s)).toEqual(i < 2 ? ['more', 'out'] : ['out']);
      if (i < 2) s = choose(s, 'more');
    }
    // 引き出しを開けるような小さな動作では、時間は進まない（C81）
    expect(s.clock).toBe(t0);
    expect(searchesLeft(s, c, Q)).toBe(0);
    expect(clueNotes(s, c, Q)).toHaveLength(3);
  });
});
const newRunCache = foundRun(c, 'aoi', 'aoi_a', 1);

describe('行き先', () => {
  it('家を出ると、病院・写真館・老人の家の3つが選べる。調べた場所は消える', () => {
    let s = searched(seedOf('alone'));
    expect(stages(s)).toEqual(['b1', 'b2', 'a3']);
    s = visit(s, 'b2');
    expect(hasClue(s, Q, 'photo')).toBe(true);
    expect(stages(s)).toEqual(['b1', 'a3']);
    s = visit(s, 'b1');
    expect(stages(s)).toEqual(['a3']);
  });
  it('調べずに離れたら、もう一度行ける', () => {
    let s = searched(seedOf('car'));
    s = choose(depart(s, 'b1'), 'leave');
    expect(stages(s)).toEqual(['b1', 'b2', 'a3']);
  });
  it('大規模火災で病院への道がふさがっていても、回り道で行ける', () => {
    const s = structuredClone(searched(seedOf('car')));
    s.worldChanges.push('WC07');
    expect(visit(s, 'b1').locationId).toBe('hospital');
  });
});

describe('真相3つ×答え4つ', () => {
  it('正しい答え＋届けるものなら、戦わずにA。届けるものは手元から消える', () => {
    for (const t of M.truths) {
      let s = visit(searched(seedOf(t.id)), t.stageId);
      expect(countItem(s, t.itemId), t.id).toBe(1);
      expect(neededForQuest(s, c, t.itemId)).toBe(true);
      const kills = s.stats.battles;
      s = choose(choose(depart(s, 'a3'), 'think'), t.answer);
      expect(s.event?.nodeId).toBe(`a_${t.id}`);
      const battles = s.stats.battles;
      s = choose(s, ids(s)[0]!);
      expect(s.stats.battles).toBe(battles);
      expect(battles - kills).toBeLessThanOrEqual(1); // 移動中の遭遇だけ
      expect(questState(s, Q).endingId, t.id).toBe('special');
      expect(countItem(s, t.itemId)).toBe(0);
      expect(s.parts).toContain('belt');
      expect(epilogueOf(s, c)!.pages.length).toBeGreaterThanOrEqual(4);
    }
  });
  it('届けるものがなければ、正しい答えでも足りない（離れて出直せる）。取りちがえると不意打ちで主と戦い、B', () => {
    for (const t of M.truths)
      for (const a of [...M.truths.map((x) => x.answer), 'unsure']) {
        let s = choose(choose(depart(searched(seedOf(t.id)), 'a3'), 'think'), a);
        const want = a === 'unsure' ? 'unsure' : a === t.answer ? 'lack' : 'wrong';
        expect(s.event?.nodeId, `${t.id} ${a}`).toBe(want);
        if (want !== 'wrong') expect(stages(choose(s, 'leave'))).toContain('a3');
        else expect(ids(s)).not.toContain('leave');
        s = step(s, { type: 'choose', choiceId: ids(s)[0]! }, c);
        expect(s.combat?.enemies.map((e) => e.enemyId)).toEqual(['BOSS_OLDMAN']);
        s = settle(s);
        expect(s.event?.nodeId).toBe('won');
        s = choose(s, 'take');
        expect(questState(s, Q).endingId).toBe('normal');
        expect(epilogueOf(s, c)!.pages.length).toBeGreaterThanOrEqual(3);
      }
  });
  it('決め手の手がかりで絶望値が2下がるのは、1つの依頼で1回だけ', () => {
    for (const t of TRUTHS) {
      let s = searched(seedOf(t));
      s = structuredClone(s);
      s.despair = 50;
      const before = s.despairReductionTotal;
      s = visit(visit(s, 'b1'), 'b2');
      expect(s.despairReductionTotal - before, t).toBe(2);
    }
  });
  it('調べずに部品だけ取ればC', () => {
    let done = 0;
    for (let seed = 1; seed <= 60; seed++) {
      let s = structuredClone(depart(hub(seed), 'a1'));
      s.event!.nodeId = 'shutter';
      s = choose(s, 'grab');
      if (s.phase === 'event') expect(s.event?.eventId).toBe('ev_q_garage_a3');
      else {
        expect(questState(s, Q).endingId).toBe('cost');
        done++;
      }
    }
    expect(done).toBeGreaterThan(10);
  });
});

describe('文章', () => {
  it('主人公ごとの一言は、必ず1人に1つだけ出る', () => {
    const pages = c.events.find((e) => e.id === 'ev_q_garage_a1')!.nodes['start']!.pages!;
    const seen = new Set<string>();
    for (const ch of c.characters) {
      const s = foundRun(c, ch.id, ch.traitSets[0]!.id, 1);
      const own = shownPages(s, c, pages).filter((p) => p.if?.some((x) => x.type === 'character'));
      expect(own, ch.id).toHaveLength(1);
      seen.add(own[0]!.text);
      expect(shownPages(s, c, pages)).toHaveLength(9); // 続けてめくるのは9ページまで（文章ガイド8章）
    }
    expect(seen.size).toBe(c.characters.length);
  });
  it('めくるボタンの言葉は、次のページがあるときだけ使う', () => {
    for (const t of TRUTHS)
      for (const ch of c.characters) {
        const s = foundRun(c, ch.id, ch.traitSets[0]!.id, seedOf(t));
        const lists = [...c.events.filter((e) => e.id.startsWith('ev_q_garage')).flatMap((e) => Object.values(e.nodes).map((n) => n.pages ?? [])), ...QUEST.endings.map((e) => e.epilogue ?? [])];
        for (const pages of lists) {
          const shown = shownPages(s, c, pages);
          expect(shown.length).toBeLessThanOrEqual(9);
          // 最後のページをめくると選択肢か結びの文が出る。動作の言葉のまま選択肢へ行ってよいのは、それで場面がつながるものだけ
          const last = shown.at(-1)?.next;
          if (last) expect(['飛びのく', '廊下へ出る'], last).toContain(last);
        }
      }
  });
  it('どの真相でも、調べた場所・寄り道のページが1枚以上ある', () => {
    for (const t of TRUTHS) {
      const s = foundRun(c, 'aoi', 'aoi_a', seedOf(t));
      for (const e of c.events.filter((x) => QUEST.stages.some((st) => st.eventId === x.id)))
        for (const [id, n] of Object.entries(e.nodes)) if (n.pages) expect(shownPages(s, c, n.pages).length, `${t} ${e.id}/${id}`).toBeGreaterThan(0);
    }
  });
});

describe('作り直す前の途中データ', () => {
  const old = (f: (s: RunState) => void): RunState => {
    const s = structuredClone(hub(4));
    f(s);
    const r = parseSave(JSON.parse(JSON.stringify(wrapRun(s))), c);
    if (!r.ok) throw new Error(r.reason);
    return r.save.run;
  };
  it('ガレージの途中なら、その依頼だけ最初から。前の手紙は消え、ほかはそのまま', () => {
    const r = old((s) => {
      Object.assign(questState(s, Q), { stageId: 'g3', sub: 'done', subStageId: null });
      s.inventory.push({ itemId: 'k_letter', qty: 1 });
    });
    expect(questState(r, Q)).toMatchObject({ stageId: 'a1', sub: 'hidden', done: false });
    expect(countItem(r, 'k_letter')).toBe(0);
    expect(r.inventory).toEqual(hub(4).inventory);
    expect(stages(r)).toEqual(['a1']);
  });
  it('場面や主との戦いの途中なら、外に出たところから続けられる', () => {
    const r = old((s) => {
      questState(s, Q).stageId = 'g3';
      s.currentQuestId = Q;
      s.locationId = 'residential';
      s.phase = 'event';
      s.event = { eventId: 'ev_q_garage_3', nodeId: 'boss', hidden: {}, revealed: [], result: null, next: null, resolvedChoices: [] };
    });
    expect(r.phase).toBe('area');
    expect(r.event).toBeNull();
    expect(depart(r, 'a1').event?.eventId).toBe('ev_q_garage_a1');
  });
  it('終わったガレージや、新しい途中データは変えない', () => {
    const done = old((s) => Object.assign(questState(s, Q), { stageId: null, done: true, endingId: 'special', sub: 'done' }));
    expect(questState(done, Q)).toMatchObject({ done: true, endingId: 'special', stageId: null });
    const s = visit(searched(seedOf('home')), 'b2');
    const r = parseSave(JSON.parse(JSON.stringify(wrapRun(s))), c);
    expect(r.ok && r.save.run).toEqual(JSON.parse(JSON.stringify(s)));
  });
});
