import { describe, expect, it } from 'vitest';
import { apMax, executeRound, SPRAINED_FLEE, startCombat, STRUCK_DAMAGE } from '../../src/core/combat';
import { CONTENT as c } from '../../src/core/content';
import { newRun, startEvent, step, visibleChoices } from '../../src/core/engine';
import { splitLog } from '../../src/core/narrate';
import { Rng } from '../../src/core/rng';
import { type Ctx, individualKnown } from '../../src/core/rules';
import { parseSave, wrapRun } from '../../src/core/save';
import { currentSpeech } from '../../src/core/speech';
import type { CombatEdge, Effect, EventDef, OutcomeDef, RunState } from '../../src/core/types';
import { SHADE_IDS, shadeCells } from '../../src/ui/art/shade';

const SHADES = c.events.filter((e) => e.kind === 'shade');
type Fight = Extract<Effect, { type: 'combat' }>;

/** 拠点で動きはじめられるところ（はじめの知らせは読んだ） */
const start = (seed: number, who = 'miho', set = 'miho_a'): RunState => {
  let s = step(newRun(c, who, set, seed), { type: 'begin' }, c);
  while (s.phase === 'notice') s = step(s, { type: 'ackNotice' }, c);
  return s;
};
const at = (seed: number, who = 'miho', set = 'miho_a'): RunState => {
  const s = start(seed, who, set);
  s.locationId = 'residential';
  s.phase = 'area';
  s.arriving = null;
  s.arrivals = c.locations.find((l) => l.id === 'residential')?.arrivals?.map((a) => a.id) ?? [];
  return s;
};
const ctxOf = (s: RunState, seed = 1): Ctx => ({ s, c, rng: new Rng(seed), changes: [] });
/** 正体を決めて、影の場面を始める */
const open = (id: string, who: string, s = at(1)): RunState => {
  startEvent(ctxOf(s), c.events.find((e) => e.id === `ev_shade_${id}`)!);
  s.event!.hidden = { who };
  return s;
};
/** 判定の成否を選んで（乱数の種を変えて）選択する */
const choose = (s: RunState, choiceId: string, want: '成功' | '失敗' = '成功'): RunState => {
  for (let i = 1; i < 400; i++) {
    const t = step({ ...structuredClone(s), rng: new Rng(i).toState() }, { type: 'choose', choiceId }, c);
    if (!t.lastRoll || t.event?.result?.text.includes(`判定：${want}］`)) return t;
  }
  throw new Error('望んだ結果が出ない');
};
const lines = (s: RunState): string[] => s.combat!.roundLog.flatMap(splitLog).map((x) => x.text);

/** 影の、すべての結果（正体ごと） */
const outcomes = (ev: EventDef): { where: string; who: string; o: OutcomeDef }[] =>
  Object.values(ev.nodes).flatMap((n) =>
    n.choices.flatMap((ch) =>
      [ch.success, ch.failure].flatMap((o) =>
        !o ? [] : o.byHidden ? Object.entries(o.byHidden.map).map(([who, x]) => ({ where: `${ev.id}/${ch.id}`, who, o: x })) : [{ where: `${ev.id}/${ch.id}`, who: '*', o }],
      ),
    ),
  );
const fights = SHADES.flatMap(outcomes).flatMap((x) => (x.o.effects ?? []).filter((e): e is Fight => e.type === 'combat').map((e) => ({ ...x, e })));

/** 遭遇するまで、乱数の種を変えてコマンドを試す */
const meet = (make: (seed: number) => RunState, cmd: Parameters<typeof step>[1], ok: (s: RunState) => boolean): RunState[] => {
  const got: RunState[] = [];
  for (let seed = 1; seed <= 600; seed++) {
    const s = step(make(seed), cmd, c);
    if (ok(s)) got.push(s);
  }
  return got;
};
const isShade = (s: RunState): boolean => !!s.event && SHADES.some((e) => e.id === s.event!.eventId);

describe('影のデータ（GDD C70）', () => {
  it('住宅街だけに6つある', () => {
    expect(SHADES).toHaveLength(6);
    expect(new Set(SHADES.map((e) => e.area))).toEqual(new Set(['residential']));
  });

  it('正体の割合は、見本の表のとおり', () => {
    for (const e of SHADES) {
      const t = Object.fromEntries(e.hiddenStateRoll!.table.map((x) => [x.value, x.weight]));
      expect(t, e.id).toEqual(e.id === 'ev_shade_parcel' ? { echo: 50, person: 25, looter: 25 } : { echo: 65, person: 35 });
    }
  });

  it('襲ってこない人とは、どの選び方でも戦闘にならない', () => {
    for (const x of fights) expect(x.who, x.where).not.toBe('person');
  });

  it('相手は、住宅街のふつうの感染者か略奪者で、主はいない', () => {
    for (const x of fights) {
      const def = c.enemies.find((e) => e.id === x.e.enemies[0])!;
      expect(def.isBoss ?? false, x.where).toBe(false);
      if (x.who === 'echo') expect(def.human, x.where).toBeUndefined();
      if (x.who === 'looter') expect(def.id, x.where).toBe('HU01');
    }
  });

  it('荷物の影では、略奪者の手がかりは、襲ってこない人と同じ文', () => {
    const t = SHADES.find((e) => e.id === 'ev_shade_parcel')!.nodes['start']!.text;
    expect(typeof t === 'object' && t.map['looter'] === t.map['person']).toBe(true);
  });

  it('帯に出る名前と選択肢は、正体を言わない', () => {
    for (const e of SHADES) for (const t of [e.title, e.nodes['start']!.pages![0]!.text, ...e.nodes['start']!.choices.map((x) => x.label)]) expect(t, e.id).not.toMatch(/感染|エコー|略奪|帰宅者|配達員/);
  });

  it('どの影にも仮の黒い影があり、画面の中におさまる', () => {
    expect(SHADES.map((e) => e.illust).sort()).toEqual(SHADE_IDS.map((x) => `shade_${x}`).sort());
    for (const id of SHADE_IDS) {
      const n = shadeCells(id)!.filter((v) => v === 1).length;
      expect(n, id).toBeGreaterThan(400);
      expect(n, id).toBeLessThan(256 * 144 * 0.2);
    }
    expect(shadeCells('nobody')).toBeNull();
  });
});

describe('影が出るところ', () => {
  it('住宅街の探索中の遭遇は影になり、いきなり戦闘にはならない', () => {
    const got = meet((n) => at(n), { type: 'explore', careful: false }, (s) => isShade(s) || s.phase === 'combat');
    expect(got.length).toBeGreaterThan(50);
    expect(got.every((s) => isShade(s) && s.phase === 'event' && !s.combat)).toBe(true);
    expect(new Set(got.map((s) => s.event!.eventId)).size).toBe(6);
    // 「目が合った」などの、いつもの遭遇の文は出さない
    expect(got.every((s) => s.lastResult?.text === '')).toBe(true);
  });

  it('住宅街へ移動してきた時の遭遇も影になる。着いた時の場面は、影が片づいてから読む', () => {
    const from = (n: number): RunState => {
      const s = start(n);
      s.areaNoise['residential'] = 5;
      return s;
    };
    const got = meet(from, { type: 'travel', to: 'residential' }, (s) => s.phase === 'event' || s.phase === 'combat');
    expect(got.length).toBeGreaterThan(20);
    expect(got.every(isShade)).toBe(true);
    const s = got.find((x) => x.event!.eventId === 'ev_shade_lace' && x.arriving)!;
    const after = step(choose(s, 'leave'), { type: 'continue' }, c);
    expect(after.phase).toBe('area');
    expect(after.arriving).toBe(s.arriving);
  });

  it('ほかの場所では、これまでどおり戦闘になる', () => {
    const got = meet((n) => ({ ...at(n), locationId: 'shopping' }), { type: 'explore', careful: false }, (s) => isShade(s) || s.phase === 'combat');
    expect(got.length).toBeGreaterThan(50);
    expect(got.some(isShade)).toBe(false);
  });

  it('同じ影は1ランに1度だけ。6つとも出たあとは、これまでどおり戦闘になる', () => {
    const seen = (ids: string[]) => (n: number): RunState => ({ ...at(n), eventCounts: Object.fromEntries(ids.map((x) => [x, 1])) });
    const five = SHADES.slice(1).map((e) => e.id);
    const one = meet(seen(five), { type: 'explore', careful: false }, isShade);
    expect(new Set(one.map((s) => s.event!.eventId))).toEqual(new Set([SHADES[0]!.id]));
    const all = meet(seen(SHADES.map((e) => e.id)), { type: 'explore', careful: false }, (s) => isShade(s) || s.phase === 'combat');
    expect(all.length).toBeGreaterThan(50);
    expect(all.some(isShade)).toBe(false);
  });

  it('呼ぶ者（別れた仲間）が現れる時は、影をはさまない', () => {
    const lost = (n: number): RunState => {
      const s = at(n);
      s.companions = [{ id: 'sayuri', status: 'lost', trust: 0, fear: 0, warned: false, talked: false, spoken: [], shortCount: 0, bittenAt: null, uses: 0, callerDone: false }];
      return s;
    };
    const id = c.companions.find((x) => x.id === 'sayuri')?.callerEnemyId;
    expect(id).toBeTruthy();
    const got = meet(lost, { type: 'explore', careful: false }, (s) => s.phase === 'combat');
    expect(got.length).toBeGreaterThan(5);
    expect(got.every((s) => s.combat!.enemies[0]!.enemyId === id)).toBe(true);
  });

  it('正体は影が出た時に決まり、選んでも、読み込み直しても変わらない。割合はおよそ表のとおり', () => {
    const got = Array.from({ length: 3000 }, (_, i) => {
      const s = at(1);
      startEvent(ctxOf(s, i + 1), c.events.find((e) => e.id === 'ev_shade_parcel')!);
      return s;
    });
    const n = (who: string): number => got.filter((s) => s.event!.hidden['who'] === who).length / got.length;
    expect(n('echo')).toBeCloseTo(0.5, 1);
    expect(n('person')).toBeCloseTo(0.25, 1);
    expect(n('looter')).toBeCloseTo(0.25, 1);
    for (const s of got.slice(0, 20)) {
      const who = s.event!.hidden['who'];
      const back = parseSave(JSON.parse(JSON.stringify(wrapRun(s))), c);
      expect(back.ok && back.save.run.event!.hidden['who']).toBe(who);
      for (const ch of visibleChoices(s, c)) for (let r = 1; r < 6; r++) expect(step({ ...structuredClone(s), rng: new Rng(r).toState() }, { type: 'choose', choiceId: ch.id }, c).event!.hidden['who']).toBe(who);
    }
  });
});

describe('影の結果', () => {
  it('襲ってこない人：戦わずに、もとの場所に戻る', () => {
    const s = choose(open('lace', 'person'), 'call');
    expect(s.combat).toBeNull();
    expect(s.event!.result!.text).toContain('手がふるえて、結べんのだ');
    expect(step(s, { type: 'continue' }, c).phase).toBe('area');
  });

  it('食料と包帯をもらえる', () => {
    const n = (s: RunState, id: string): number => s.inventory.filter((x) => x.itemId === id).reduce((a, x) => a + x.qty, 0);
    const a = open('parcel', 'person');
    a.inventory = [];
    expect(n(choose(a, 'call'), 'c_food')).toBe(1);
    const b = open('lap', 'person');
    b.inventory = [];
    expect(n(choose(b, 'sit'), 'm_bandage')).toBe(1);
  });

  it('襲ってこない人を殴ると、精神力−2・絶望値+2', () => {
    const s = open('wall', 'person');
    const t = choose(s, 'strike');
    expect(t.combat).toBeNull();
    expect(t.player.mind).toBe(s.player.mind - 2);
    expect(t.despair).toBe(s.despair + 2);
  });

  it('略奪者に気づかれずに箱の中を見たら、先制で戦うか、離れるかを選べる', () => {
    const s = step(choose(open('parcel', 'looter'), 'look'), { type: 'continue' }, c);
    expect(s.event!.nodeId).toBe('looter');
    const f = step(choose(s, 'strike'), { type: 'continue' }, c);
    expect(f.phase).toBe('combat');
    expect(f.combat!.opening).toBe('first');
    expect(f.combat!.enemies[0]!.enemyId).toBe('HU01');
    expect(step(choose(s, 'leave'), { type: 'continue' }, c).phase).toBe('area');
  });

  it('依頼へ向かう途中の影が戦わずに終わったら、依頼の場面が始まる', () => {
    const s = at(3);
    const q = s.quests[0]!;
    const stage = c.quests.find((x) => x.id === q.questId)!.stages.find((x) => x.id === q.stageId)!;
    s.locationId = stage.area;
    s.pendingQuestStage = { questId: q.questId, stageId: stage.id };
    const t = step(choose(open('lace', 'person', s), 'call'), { type: 'continue' }, c);
    expect(t.event!.eventId).toBe(stage.eventId);
    expect(t.pendingQuestStage).toBeNull();
  });
});

describe('影のあとの戦闘', () => {
  it('登場文は影の続きになり、いつもの登場文は出ない。始まりの文は、どれも主語があって26字・3行まで', () => {
    for (const x of fights) {
      const def = c.enemies.find((e) => e.id === x.e.enemies[0])!;
      for (const [who, set] of [['miho', 'miho_a'], ['aoi', 'aoi_a'], ['aoi', 'aoi_b']] as const) {
        const s = at(1, who, set);
        startCombat(ctxOf(s), { enemies: x.e.enemies, start: x.e.start, ...(x.e.edge ? { edge: x.e.edge } : {}), open: x.e.open!, ...(x.e.voice ? { voice: x.e.voice } : {}) });
        const got = lines(s);
        const usual = Object.values(def.narration.open).flat().flatMap((t) => t.replaceAll('{who}', def.narration.who).split('\n'));
        const own = x.e.open![s.combat!.opening]!;
        expect(got.length, x.where).toBeGreaterThan(1);
        expect(own, `${x.where}（${s.combat!.opening}）`).toBeTruthy();
        expect(own.split('\n').some((l) => usual.includes(l.replaceAll('{who}', def.narration.who)) && !l.startsWith('感染者ではない')), x.where).toBe(false);
        expect(got.slice(0, own.split('\n').length).join('\n'), x.where).not.toMatch(/\{/);
        expect(own, x.where).toMatch(/\{who\}/);
      }
    }
  });

  it('不意打ちを受けない葵では、ふつうの始まりの文になる', () => {
    const x = fights.find((f) => f.where === 'ev_shade_lace/look' && f.e.start === 'ambush')!;
    const set = c.characters.find((ch) => ch.id === 'aoi')!.traitSets.find((t) => {
      const s = at(1, 'aoi', t.id);
      startCombat(ctxOf(s), { enemies: ['EN01'], start: 'ambush' });
      return s.combat!.opening === 'normal';
    })!;
    const s = at(1, 'aoi', set.id);
    startCombat(ctxOf(s), { enemies: x.e.enemies, start: 'ambush', open: x.e.open! });
    expect(lines(s)[0]).toBe('葵は、とっさに横へ飛びのいた。');
  });

  it('影で聞いた声は、最初のターンだけ敵の欄に出て、ログではくり返さない', () => {
    const s = step(choose(open('wall', 'echo'), 'near'), { type: 'continue' }, c);
    const e = s.combat!.enemies[0]!;
    expect(currentSpeech(s, c, e).text).toBe('…モォ……イイ……カァイ……');
    expect(lines(s).some((l) => l.startsWith('帰宅者「'))).toBe(false);
    s.combat!.round = 2;
    expect(currentSpeech(s, c, e).text).not.toBe('…モォ……イイ……カァイ……');
  });

  const begin = (edge?: CombatEdge, seed = 1): Ctx => {
    const ctx = ctxOf(at(1), seed);
    startCombat(ctx, { enemies: ['EN01'], start: 'normal', ...(edge ? { edge } : {}) });
    return ctx;
  };

  it('声を聞いた：1手目だけ分かっている。ほかの同じ敵には残らない', () => {
    const { s } = begin('heard');
    expect(individualKnown(s, c, begin().s.combat!.enemies[0]!)).toBe(0);
    expect(individualKnown(s, c, s.combat!.enemies[0]!)).toBe(1);
    expect(s.echoKnown['EN01'] ?? 0).toBe(0);
    expect(s.decoded).not.toContain('EN01');
  });

  it('身構えた：最初のターンだけAP+2', () => {
    const base = apMax(begin().s, c);
    const ctx = begin('braced');
    expect(apMax(ctx.s, c)).toBe(base + 2);
    ctx.s.player.hp = 20;
    executeRound(ctx, [{ action: 'guard' }]);
    expect(ctx.s.combat!.round).toBe(2);
    expect(apMax(ctx.s, c)).toBe(base);
  });

  it('足をくじいた：同じ出目でも逃げにくい。負傷の状態は付かない', () => {
    const rate = (edge?: CombatEdge): number => {
      let n = 0;
      for (let i = 1; i <= 1500; i++) {
        const ctx = begin(edge, i);
        ctx.s.player.hp = 20;
        ctx.s.combat!.enemies[0]!.intent = 'bite';
        executeRound(ctx, [{ action: 'flee' }]);
        if (ctx.s.combat!.over === 'fled') n++;
      }
      return n / 1500;
    };
    expect(rate() - rate('sprained')).toBeCloseTo(-SPRAINED_FLEE / 10, 1);
    expect(begin('sprained').s.player.conditions).toEqual(begin().s.player.conditions);
  });

  it('響いた音：騒音2で始まる。先に殴った：体力−3で始まる', () => {
    expect(begin().s.combat!.noise).toBe(0);
    expect(begin('loud').s.combat!.noise).toBe(2);
    expect(begin('struck').s.combat!.enemies[0]!.hp).toBe(c.enemies.find((e) => e.id === 'EN01')!.hp - STRUCK_DAMAGE);
  });

  it('どの効果も、始まりの知らせが1行出る', () => {
    for (const [edge, name] of [['heard', '声を聞いた'], ['braced', '身構えた'], ['sprained', '足をくじいた'], ['loud', '響いた音'], ['struck', '先に殴った']] as const)
      expect(lines(begin(edge).s).filter((l) => l.startsWith(`（${name}：`)), edge).toHaveLength(1);
  });
});
