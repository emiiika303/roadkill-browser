/** 謎を解く依頼（ガレージのほか）：どの真相でも、手がかり・行き先・答え・結末がつながる */
import { describe, expect, it } from 'vitest';
import { CONTENT as c } from '../../src/core/content';
import { availableQuestStages, BIG_QUESTS, pickQuests, questState, step, visibleChoices } from '../../src/core/engine';
import { clueNotes, hasClue, offeredSpots, searchesLeft, truthOf } from '../../src/core/mystery';
import { Rng } from '../../src/core/rng';
import { countItem, neededForQuest } from '../../src/core/rules';
import { parseSave, wrapRun } from '../../src/core/save';
import { epilogueOf, shownPages } from '../../src/core/story';
import type { MysteryDef, RunState } from '../../src/core/types';
import { atShade, passShade, foundRun } from './fixtures';

/** 段階のidは、main＝入口・調べる場所・主の場所。boss＝戦う主（2つめがあれば、答えは合っていて物がないときの主）。cost＝部品だけ取って逃げる場面 */
const QUESTS = [
  { id: 'q_hospital', main: ['h1', 'h2', 'h3'], boss: ['BOSS_DIRECTOR'], cost: { event: 'ev_q_hosp_1', node: 'cage', choice: 'grab' } },
  { id: 'q_school', main: ['c1', 'c2', 'c3'], boss: ['BOSS_BROADCAST'], cost: { event: 'ev_q_sch_1', node: 'cage', choice: 'grab' } },
  { id: 'q_father', main: ['d1', 'd2', 'd3'], boss: ['BOSS_FATHER'], cost: { event: 'ev_q_fat_1', node: 'cage', choice: 'grab' } },
  { id: 'q_river', main: ['v1', 'v2', 'v3'], boss: ['BOSS_LEVEE', 'BOSS_LEVEE_HALF'], cost: { event: 'ev_q_riv_1', node: 'cage', choice: 'grab' } },
] as const;

/** その依頼が入っている周回。抽選で外れたときは、同じ部品の枠と入れかえる */
function hub(questId: string, seed: number, ch = 'aoi'): RunState {
  let s = step(foundRun(c, ch, `${ch}_a`, seed), { type: 'begin' }, c);
  while (s.phase === 'notice') s = step(s, { type: 'ackNotice' }, c);
  s = structuredClone(s);
  s.player.hp = s.player.hpMax = 999;
  s.player.mind = s.player.mindMax = 999;
  const q = c.quests.find((x) => x.id === questId)!;
  if (!s.quests.some((x) => x.questId === questId)) {
    const at = s.quests.findIndex((x) => c.quests.find((y) => y.id === x.questId)!.partId === q.partId);
    s.quests[at] = { questId, stageId: q.stages[0]!.id, sub: 'hidden', subStageId: null, done: false, endingId: null };
  }
  return s;
}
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
/** 街の崩壊の知らせが出ていたら閉じる */
function ack(s0: RunState): RunState {
  let s = s0;
  while (s.phase === 'notice') s = step(s, { type: 'ackNotice' }, c);
  return s;
}
const choose = (s: RunState, id: string): RunState => settle(step(s, { type: 'choose', choiceId: id }, c));
const ids = (s: RunState): string[] => visibleChoices(s, c).map((x) => x.id);

/** 途中の戦い（難しさの見直し）を、判定のない道で越える */
function pass(s0: RunState): RunState {
  let s = s0;
  const at = s.event?.eventId;
  for (let i = 0; i < 6 && s.event && s.event.eventId === at && s.event.nodeId !== 'start'; i++) s = choose(s, visibleChoices(s, c).find((x) => x.kind === 'auto')!.id);
  return s;
}

describe.each(QUESTS)('$id', ({ id: Q, main, boss, cost }) => {
  const quest = c.quests.find((q) => q.id === Q)!;
  const M: MysteryDef = quest.mystery!;
  const events = c.events.filter((e) => quest.stages.some((st) => st.eventId === e.id));
  const seedOf = (truth: string): number => {
    for (let seed = 1; ; seed++) if (truthOf(foundRun(c, 'aoi', 'aoi_a', seed), c, Q)?.id === truth) return seed;
  };
  const depart = (s: RunState, stageId: string): RunState => settle(step(ack(s), { type: 'questDepart', questId: Q, stageId }, c));
  const stages = (s: RunState): string[] => availableQuestStages(s, c).filter((x) => x.questId === Q).map((x) => x.stage.id);
  const sides = quest.stages.find((x) => x.id === main[2])!.side!;
  const search = (seed: number): RunState => choose(pass(choose(depart(hub(Q, seed), main[0]), 'enter')), 'look');
  const searched = (seed: number): RunState => {
    let s = search(seed);
    while (s.event?.nodeId === 'search') {
      s = choose(s, ids(s)[0]!);
      s = choose(s, ids(s).includes('more') ? 'more' : 'out');
    }
    return choose(s, 'go');
  };
  /** 寄り道を、いちばん上の判定なしの選択肢で最後まで進める */
  const visit = (s0: RunState, stageId: string): RunState => {
    let s = depart(s0, stageId);
    for (let i = 0; i < 20 && s.phase === 'event'; i++) s = choose(s, visibleChoices(s, c).find((x) => x.kind === 'auto')!.id);
    return s;
  };

  it('真相はほぼ同じ割合。調べられる場所は毎回4か所で、組み合わせが変わる。調べられるのは3か所まで', () => {
    const base = foundRun(c, 'aoi', 'aoi_a', 1);
    const n: Record<string, number> = {};
    const seen = new Set<string>();
    for (let seed = 1; seed <= 1500; seed++) {
      const s = { ...base, seed } as RunState;
      n[truthOf(s, c, Q)!.id] = (n[truthOf(s, c, Q)!.id] ?? 0) + 1;
      const spots = offeredSpots(s, c, Q);
      expect(spots).toHaveLength(4);
      expect(spots).toEqual(expect.arrayContaining(M.alwaysSpots));
      seen.add(spots.join());
    }
    for (const t of M.truths) expect(n[t.id], t.id).toBeGreaterThan(400);
    expect(seen.size).toBe(4);
    let s = search(5);
    for (let i = 0; i < 3; i++) {
      s = choose(s, ids(s)[0]!);
      expect(ids(s)).toEqual(i < 2 ? ['more', 'out'] : ['out']);
      if (i < 2) s = choose(s, 'more');
    }
    expect(searchesLeft(s, c, Q)).toBe(0);
    expect(clueNotes(s, c, Q)).toHaveLength(3);
  });

  it('調べたあとは、寄り道と主の場所が選べる。寄り道は1回ずつ。決め手で絶望値が下がるのは1回だけ', () => {
    for (const t of M.truths) {
      let s = structuredClone(searched(seedOf(t.id)));
      s.despair = 50;
      const before = s.despairReductionTotal;
      expect(stages(s).sort()).toEqual([...sides, main[2]].sort());
      s = choose(depart(s, sides[0]!), 'leave');
      expect(stages(s).sort()).toEqual([...sides, main[2]].sort());
      for (const x of sides) s = visit(s, x);
      expect(stages(s)).toEqual([main[2]]);
      expect(M.clues.filter((x) => !x.spot).every((x) => hasClue(s, Q, x.id))).toBe(true);
      expect(s.despairReductionTotal - before, t.id).toBeGreaterThanOrEqual(2);
      expect(s.despairReductionTotal - before, t.id).toBeLessThan(6);
    }
  });

  it('正しい答え＋見せる物なら、戦わずにA。物は手元から消える', () => {
    for (const t of M.truths) {
      let s = visit(searched(seedOf(t.id)), t.stageId);
      expect(countItem(s, t.itemId), t.id).toBe(1);
      expect(neededForQuest(s, c, t.itemId)).toBe(true);
      s = choose(choose(depart(s, main[2]), 'think'), t.answer);
      expect(s.event?.nodeId).toBe(`a_${t.id}`);
      for (const pick of ids(s)) {
        const battles = s.stats.battles;
        const end = choose(s, pick);
        expect(end.stats.battles).toBe(battles);
        expect(questState(end, Q).endingId, t.id).toBe('special');
        expect(countItem(end, t.itemId)).toBe(0);
        expect(end.parts).toContain(quest.partId);
        expect(epilogueOf(end, c)!.pages.length).toBeGreaterThanOrEqual(4);
      }
    }
  });

  it('物がなければ足りない（離れて出直せる）。取りちがえると不意打ちで主と戦い、B', () => {
    for (const t of M.truths)
      for (const a of [...M.truths.map((x) => x.answer), 'unsure']) {
        let s = choose(choose(depart(searched(seedOf(t.id)), main[2]), 'think'), a);
        const want = a === 'unsure' ? 'unsure' : a === t.answer ? 'lack' : 'wrong';
        expect(s.event?.nodeId, `${t.id} ${a}`).toBe(want);
        if (want !== 'wrong') expect(stages(choose(s, 'leave'))).toContain(main[2]);
        else expect(ids(s)).not.toContain('leave');
        for (const pick of ids(s).filter((x) => x !== 'leave')) {
          let e = step(s, { type: 'choose', choiceId: pick }, c);
          expect(e.combat?.enemies.map((x) => x.enemyId)).toEqual([want === 'lack' ? boss.at(-1) : boss[0]]);
          e = settle(e);
          expect(e.event?.nodeId).toBe('won');
          e = choose(e, ids(e)[0]!);
          expect(questState(e, Q).endingId).toBe('normal');
          // 戦いで噛まれたときは、感染の知らせが先に出る
          while (e.phase === 'notice' && !epilogueOf(e, c)) e = step(e, { type: 'ackNotice' }, c);
          expect(epilogueOf(e, c)!.pages.length).toBeGreaterThanOrEqual(3);
        }
        s = depart(searched(seedOf(t.id)), main[2]);
        expect(ids(s)).toEqual(['think', 'fight', 'leave']);
      }
  });

  it('調べずに部品だけ取ればC', () => {
    let done = 0;
    for (let seed = 1; seed <= 40; seed++) {
      let s = structuredClone(depart(hub(Q, seed), main[0]));
      expect(s.event?.eventId).toBe(cost.event);
      s.event!.nodeId = cost.node;
      s = choose(s, cost.choice);
      if (s.phase !== 'event') {
        expect(questState(s, Q).endingId).toBe('cost');
        done++;
      }
    }
    expect(done).toBeGreaterThan(5);
  });

  it('途中の出来事は、どれを選んでも次の場面へ進む', () => {
    for (const stageId of sides) {
      const ev = events.find((e) => e.id === quest.stages.find((x) => x.id === stageId)!.eventId)!;
      const names = Object.keys(ev.nodes).filter((x) => x.startsWith('i_'));
      expect(names).toHaveLength(3);
      for (const n of names)
        for (const ch of ev.nodes[n]!.choices)
          for (const o of [ch.success, ch.failure]) {
            if (!o) continue;
            const to = o.effects?.find((x) => x.type === 'combat')?.onWin ?? o.next;
            expect(typeof to === 'string' && ev.nodes[to], `${n}/${ch.id}`).toBeTruthy();
          }
    }
  });

  it('主人公ごとの一言は1人に1つ。続けてめくるのは9ページまで。どの真相でも読むページがある', () => {
    const lines = new Set<string>();
    const lists = [...events.flatMap((e) => Object.entries(e.nodes).map(([id, n]) => ({ w: `${e.id}/${id}`, pages: n.pages ?? [] }))), ...quest.endings.map((e) => ({ w: e.id, pages: e.epilogue ?? [] }))];
    for (const ch of c.characters)
      for (const t of M.truths) {
        const s = structuredClone(foundRun(c, ch.id, ch.traitSets[0]!.id, seedOf(t.id)));
        const own = shownPages(s, c, events[0]!.nodes['start']!.pages!).filter((p) => p.if?.some((x) => x.type === 'character'));
        expect(own, ch.id).toHaveLength(1);
        lines.add(own[0]!.text);
        for (const done of [false, true]) {
          if (done) for (const x of M.clues) s.flags[`clue:${Q}:${x.id}`] = true;
          for (const { w, pages } of lists) {
            const shown = shownPages(s, c, pages);
            expect(shown.length, `${w} ${t.id}`).toBeLessThanOrEqual(9);
            // 分かったことの整理は、手がかりを見つけてからしか出ない
            if (pages.length && (done || !w.endsWith('/recap'))) expect(shown.length, `${w} ${t.id}`).toBeGreaterThan(0);
            expect(shown.at(-1)?.next, `${w} ${t.id} の最後のページ`).toBeUndefined();
          }
        }
      }
    expect(lines.size).toBe(c.characters.length);
  });

  it('後日談は、どの真相でも150〜450文字（Aがいちばん長い）', () => {
    for (const t of M.truths) {
      const s = foundRun(c, 'aoi', 'aoi_a', seedOf(t.id));
      const len = (id: string): number => {
        const e = quest.endings.find((x) => x.id === id)!;
        return [...shownPages(s, c, e.epilogue!).map((p) => p.text), e.text].join('').replace(/[\n　]/g, '').length;
      };
      for (const id of ['special', 'normal', 'cost']) {
        expect(len(id), `${t.id} ${id}`).toBeGreaterThanOrEqual(150);
        expect(len(id), `${t.id} ${id}`).toBeLessThanOrEqual(450);
      }
      expect(len('special')).toBeGreaterThan(len('cost'));
    }
  });
});

/** 分かったことの整理（GDD C79）。only＝この言葉は、どれかの手がかりを見つけるまで書かない */
const RECAPS = [
  {
    id: 'q_school',
    finds: { home: 'ev_q_sch_b1', shop: 'ev_q_sch_b2' },
    gate: 'ev_q_sch_3',
    only: {
      gone: [['亡くな', ['home', 'desk']], ['悔やんで', ['home']], ['屋上に\nみどりがいた', ['script']], ['葉書', ['shop']], ['合図ではない', ['code']]],
      lock: [['噛まれ', ['home', 'board', 'script', 'desk']], ['来るな', ['code', 'board', 'shop']], ['鍵', ['home', 'shoes']], ['約束', ['shop']]],
      bro: [['怖くて', ['shoes']], ['助けを呼ぶ合図', ['code']], ['迎えに来て', ['home']], ['レコード', ['shop']], ['放送室', ['board']]],
    },
  },
  {
    id: 'q_river',
    finds: { post: 'ev_q_riv_b1', bridge: 'ev_q_riv_b2' },
    gate: 'ev_q_riv_3',
    only: {
      signal: [['役所', ['bridge']], ['もう開かない', ['bridge']], ['約束', ['log']], ['木槌', ['post', 'altar']], ['北橋', ['boots']]],
      wall: [['四百人', ['bridge']], ['団地', ['log', 'scope', 'bridge']], ['ハンドル', ['post']], ['大水', ['altar']]],
      lost: [['亡くなって', ['bridge']], ['流された', ['log', 'post']], ['清造', ['log', 'post', 'bridge', 'cups', 'altar']], ['まだ見つかっていない', ['log', 'post']]],
    },
  },
] as const;

describe.each(RECAPS)('分かったことの整理：$id', ({ id: Q, finds, gate, only }) => {
  const m = c.quests.find((q) => q.id === Q)!.mystery!;
  const spots = m.clues.filter((x) => x.spot).map((x) => x.id);
  const keys = Object.keys(finds);
  const node = (eventId: string, nodeId: string) => c.events.find((e) => e.id === eventId)!.nodes[nodeId]!;
  const isRecap = (p: { if?: readonly { type: string }[] }): boolean => !!p.if?.some((x) => x.type === 'clues');
  const HEAD = '分かったことを、整理する。';
  /** 調べた場所（3か所まで）と寄り道の、すべての組み合わせ */
  const sets = [...Array(2 ** (spots.length + keys.length)).keys()].map((n) => [...spots, ...keys].filter((_, i) => n & (1 << i))).filter((x) => x.filter((y) => spots.includes(y)).length <= m.searchLimit);
  const run = (truth: string, found: readonly string[]): RunState => {
    let seed = 1;
    while (truthOf(foundRun(c, 'aoi', 'aoi_a', seed), c, Q)?.id !== truth) seed++;
    const s = foundRun(c, 'aoi', 'aoi_a', seed);
    for (const x of found) s.flags[`clue:${Q}:${x}`] = true;
    return s;
  };

  it.each(m.truths.map((t) => t.id))('%s：見つけた手がかりの分だけ、見出しは最初に1回。知らないことは書かない', (truth) => {
    for (const found of sets) {
      const s = run(truth, found);
      const lists = [{ w: '答える直前', pages: node(gate, 'gate').pages! }, ...keys.filter((k) => found.includes(k)).map((k) => ({ w: k, pages: node(finds[k as keyof typeof finds], 'recap').pages! }))];
      for (const { w, pages } of lists) {
        const at = `${w}（${found.join('・')}）`;
        const texts = shownPages(s, c, pages).filter(isRecap).map((p) => p.text);
        expect(texts.filter((x) => x.startsWith(HEAD)).length, at).toBe(found.length ? 1 : 0);
        if (!found.length) expect(texts, at).toEqual([]);
        else expect(texts[0], at).toContain(HEAD);
        expect(new Set(texts).size, at).toBe(texts.length);
        expect(texts.length, at).toBeLessThanOrEqual(6);
        const all = texts.join('\n');
        for (const [word, need] of only[truth as keyof typeof only] as readonly (readonly [string, readonly string[]])[]) if (all.includes(word)) expect(need.some((x) => found.includes(x)), `${at}「${word}」`).toBe(true);
        // 決め手を見つけたら「まだ、決め手はない」とは言わない
        if (keys.some((k) => found.includes(k))) expect(all, at).not.toContain('決め手はない');
      }
    }
  });

  it('決め手を見つけた場面でも、答える直前でも、必ず出る。見つけた場面のあとは、街に戻る', () => {
    for (const t of m.truths)
      for (const [clue, eventId] of Object.entries(finds)) {
        const ev = c.events.find((e) => e.id === eventId)!;
        for (const [nodeId, n] of Object.entries(ev.nodes))
          for (const ch of n.choices) {
            const o = ch.success;
            if (!('effects' in o) || !o.effects?.some((x) => x.type === 'clue')) continue;
            expect(o.next, `${eventId}/${nodeId}/${ch.id}`).toBe('recap');
          }
        let s = structuredClone(hub(Q, run(t.id, []).seed));
        Object.assign(s, { phase: 'event', currentQuestId: Q, locationId: ev.area });
        const from = Object.entries(ev.nodes).find(([, n]) => n.choices.some((ch) => 'next' in ch.success && ch.success.next === 'recap'))![0];
        s.event = { eventId, nodeId: from, hidden: {}, revealed: [], result: null, next: null, resolvedChoices: [] };
        s = choose(s, ids(s)[0]!);
        expect(s.event?.nodeId).toBe('recap');
        expect(hasClue(s, Q, clue)).toBe(true);
        const clock = s.clock;
        expect(shownPages(s, c, ev.nodes['recap']!.pages!)[0]!.text).toContain(HEAD);
        s = choose(s, 'go');
        expect(s.event).toBeNull();
        expect(s.clock).toBe(clock);
      }
  });

  it('同じ条件のページは、3か所とも同じ文（1か所だけ直して、食い違わないように）', () => {
    const both = new Map<string, string[]>();
    const owners = [node(gate, 'gate'), ...Object.values(finds).map((e) => node(e, 'recap'))];
    for (const n of owners) {
      const mine = new Map<string, string[]>();
      for (const p of n.pages!.filter(isRecap)) mine.set(JSON.stringify(p.if), [...(mine.get(JSON.stringify(p.if)) ?? []), p.text]);
      for (const [k, texts] of mine) {
        expect(both.get(k) ?? texts).toEqual(texts);
        both.set(k, texts);
      }
    }
    expect(both.size).toBeGreaterThan(20);
  });
});

describe('1周の依頼の選び方', () => {
  it('大きな依頼が2本、小さな依頼が3本。部品は5種そろい、どの依頼も出る', () => {
    const seen = new Map<string, number>();
    for (let seed = 1; seed <= 400; seed++) {
      const picked = pickQuests(c, new Rng(seed), 'none').map((id) => c.quests.find((q) => q.id === id)!);
      expect(picked.filter((q) => q.mystery)).toHaveLength(BIG_QUESTS);
      expect(new Set(picked.map((q) => q.partId)).size).toBe(c.parts.length);
      for (const q of picked) seen.set(q.id, (seen.get(q.id) ?? 0) + 1);
    }
    // 大きな依頼は1本につき約40%、小さな依頼は約60%
    for (const q of c.quests) expect(seen.get(q.id) ?? 0, q.id).toBeGreaterThan(q.mystery ? 115 : 195);
  });
});

describe('作り直す前の途中データ', () => {
  it.each([
    ['q_school', 'ev_q_sch_1', 'gym', 'k_chime_key'],
    ['q_father', 'ev_q_fat_3', 'boss', 'k_photo'],
    ['q_river', 'ev_q_riv_1', 'house', 'k_chime_key'],
    ['q_hospital', 'ev_q_hosp_3', 'boss', 'k_chart'],
  ])('%s：なくなった場面・寄り道・大事な物を外して、続きから遊べる', (questId, eventId, nodeId, itemId) => {
    const old = structuredClone(hub(questId, 7));
    const qs = old.quests.find((x) => x.questId === questId)!;
    qs.sub = 'done';
    old.currentQuestId = questId;
    old.locationId = c.events.find((e) => e.id === eventId)!.area;
    old.phase = 'event';
    old.event = { eventId, nodeId, hidden: {}, revealed: [], result: null, next: null, resolvedChoices: [] };
    old.inventory.push({ itemId, qty: 1 }, { itemId: 'm_bandage', qty: 1 });
    const back = parseSave(JSON.parse(JSON.stringify(wrapRun(old))), c);
    expect(back.ok).toBe(true);
    if (!back.ok) return;
    const s = back.save.run;
    expect(s.phase).toBe('area');
    expect(s.event).toBeNull();
    expect(s.inventory.some((x) => x.itemId === itemId)).toBe(false);
    expect(s.inventory.length).toBe(old.inventory.length - 1);
    expect(s.quests.find((x) => x.questId === questId)!.sub).toBe('hidden');
    expect(() => step(s, { type: 'questDepart', questId, stageId: qs.stageId! }, c)).not.toThrow();
  });
});
