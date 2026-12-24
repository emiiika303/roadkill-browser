import { describe, expect, it } from 'vitest';
import { executeRound, startCombat, useItemEffect } from '../../src/core/combat';
import { CONTENT as c } from '../../src/core/content';
import { applyEffect, newRun, START_CLOCK, startEvent, step } from '../../src/core/engine';
import { Rng } from '../../src/core/rng';
import { addTime, changeDespair, checkDefeat, type Ctx } from '../../src/core/rules';
import { parseSave, wrapRun } from '../../src/core/save';
import { endingPages, endingText } from '../../src/core/story';
import type { CompanionState, RunState, RunStats } from '../../src/core/types';
import { simulate } from '../../src/devtools/sim';
import { lastPlace, NO_RECORD, recordMain, recordMore, survivedText } from '../../src/ui/result';

const LATER = ['despairMax', 'echoes', 'humans', 'food', 'water', 'hungry', 'thirsty', 'shades', 'shadesPassed'] as const satisfies (keyof RunStats)[];
const ctxOf = (s: RunState, seed = 1): Ctx => ({ s, c, rng: new Rng(seed), changes: [] });
const inHub = (seed = 7, who = 'aoi'): RunState => {
  let s = newRun(c, who, `${who}_a`, seed);
  s = step(s, { type: 'begin' }, c);
  while (s.phase === 'notice') s = step(s, { type: 'ackNotice' }, c);
  return s;
};
/** 前の版のセーブ：あとから足した記録がない */
const old = (s: RunState): RunState => {
  const x = structuredClone(s);
  for (const k of LATER) delete x.stats[k];
  return x;
};
const mate = (id: string, status: CompanionState['status'] = 'with'): CompanionState => ({
  id, status, trust: 50, fear: 0, warned: false, talked: false, spoken: [], shortCount: 0, bittenAt: null, uses: 0, callerDone: false,
});
const value = (rows: { label: string; value: string }[], label: string): string | undefined => rows.find((r) => r.label === label)?.value;
const all = (): boolean => true;
const none = (): boolean => false;
const over = (s: RunState, kind: 'clear' | 'defeat', endingId: string, routeId?: string): RunState => ({
  ...s, phase: 'result', outcome: { kind, endingId, ...(routeId ? { routeId } : {}) },
});

describe('リザルトの記録を数える（GDD C71）', () => {
  it('いちばん高かった絶望値は、下がっても残る', () => {
    const s = inHub();
    changeDespair(ctxOf(s), 50);
    const top = s.despair;
    changeDespair(ctxOf(s), -20);
    expect(s.despair).toBe(top - 20);
    expect(s.stats.despairMax).toBe(top);
    changeDespair(ctxOf(s), 500);
    expect(s.stats.despairMax).toBe(100);
  });

  it('時間で減った食料・水を数え、なければ、がまんした回数を数える', () => {
    const s = inHub();
    s.inventory = [{ itemId: 'c_water', qty: 1 }, { itemId: 'c_food', qty: 1 }];
    addTime(ctxOf(s), 24 * 60);
    expect(s.stats).toMatchObject({ water: 1, thirsty: 3, food: 1, hungry: 1 });
  });

  it('自分で使った分と料理は数える。捨てた分・渡した分・作るのに使った分は数えない', () => {
    let s = inHub();
    s.inventory = [{ itemId: 'c_water', qty: 2 }, { itemId: 'c_food', qty: 3 }, { itemId: 'c_hot_meal', qty: 1 }, { itemId: 'c_drink', qty: 1 }];
    s = step(s, { type: 'useItem', index: 0 }, c);
    expect(s.stats).toMatchObject({ water: 1, food: 0 });
    s = step(s, { type: 'baseAction', action: 'cook' }, c);
    expect(s.stats).toMatchObject({ water: 1, food: 1 });
    // 温かい食事は、食料1と水1で作る
    s = step(s, { type: 'useItem', index: s.inventory.findIndex((e) => e.itemId === 'c_hot_meal') }, c);
    expect(s.stats).toMatchObject({ water: 2, food: 2 });
    s = step(s, { type: 'useItem', index: s.inventory.findIndex((e) => e.itemId === 'c_drink') }, c);
    applyEffect(ctxOf(s), { type: 'item', itemId: 'c_water', qty: -1 });
    s.knownRecipes.push('r_hot_meal');
    s.materials['fuel'] = 1;
    s.inventory.push({ itemId: 'c_water', qty: 1 });
    s = step(s, { type: 'craft', recipeId: 'r_hot_meal' }, c);
    s = step(s, { type: 'dropItem', index: s.inventory.findIndex((e) => e.itemId === 'c_food') }, c);
    expect(s.stats).toMatchObject({ water: 2, food: 2 });
    // 治療品は食べ物に入れない
    useItemEffect(ctxOf(s), 'm_painkiller');
    expect(s.stats).toMatchObject({ water: 2, food: 2 });
  });

  it('倒した感染者と、殺した人間を分けて数える', () => {
    for (const [enemy, key] of [['EN01', 'echoes'], ['HU02', 'humans']] as const) {
      const hit = Array.from({ length: 60 }, (_, seed) => {
        const s = inHub(seed + 1);
        s.player.stats.STR = 30;
        const ctx = ctxOf(s, seed + 1);
        startCombat(ctx, { enemies: [enemy], start: 'first' });
        s.combat!.enemies[0]!.hp = 1;
        executeRound(ctx, [{ action: 'attack', target: s.combat!.enemies[0]!.uid }]);
        return s;
      }).find((s) => s.combat!.enemies[0]!.dead && !s.combat!.enemies[0]!.gone);
      expect(hit!.stats).toMatchObject({ kills: 1, echoes: 0, humans: 0, [key]: 1 });
    }
  });

  it('影：出会った数、戦わずに済んだ数、殴ってしまった人', () => {
    const shade = (id: string, who: string, choiceId: string): RunState => {
      const s = inHub();
      startEvent(ctxOf(s), c.events.find((e) => e.id === id)!);
      s.event!.hidden['who'] = who;
      return step(s, { type: 'choose', choiceId }, c);
    };
    expect(shade('ev_shade_wall', 'person', 'strike').stats).toMatchObject({ shades: 1, shadesPassed: 0, humans: 1, kills: 0 });
    expect(shade('ev_shade_lace', 'person', 'call').stats).toMatchObject({ shades: 1, shadesPassed: 1, humans: 0 });
    expect(shade('ev_shade_lace', 'echo', 'call').stats).toMatchObject({ shades: 1, shadesPassed: 0 });
    expect(shade('ev_shade_lace', 'echo', 'leave').stats).toMatchObject({ shades: 1, shadesPassed: 1 });
  });

  it('自動周回でも、数のつじつまが合う。リザルトも必ず作れる', () => {
    let shades = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const s = simulate(c, seed * 31, seed % 2 ? 'random' : 'questSub').final!;
      const st = s.stats as Required<RunStats>;
      shades += st.shades;
      expect(st.echoes + st.humans).toBeGreaterThanOrEqual(st.kills);
      expect(st.echoes).toBeLessThanOrEqual(st.kills);
      expect(st.shadesPassed).toBeLessThanOrEqual(st.shades);
      expect(st.shades).toBe(c.events.filter((e) => e.kind === 'shade').reduce((n, e) => n + (s.eventCounts[e.id] ?? 0), 0));
      expect(st.despairMax).toBeGreaterThanOrEqual(s.despair);
      expect(st.water + st.thirsty).toBeGreaterThanOrEqual(Math.floor((s.clock - START_CLOCK) / 360));
      const { rows, quests } = recordMore(s, c);
      const text = JSON.stringify([recordMain(s, c), rows, quests, endingPages(s, c, all)]);
      expect(text).not.toMatch(/undefined|NaN|記録なし|\{name\}/);
      expect(quests).toHaveLength(5);
    }
    expect(shades).toBeGreaterThan(10);
  });
});

describe('前の版のセーブ', () => {
  it('読み込めて、続きも遊べる。途中からは数えず「記録なし」と出す', () => {
    const r = parseSave(JSON.parse(JSON.stringify(wrapRun(old(inHub())))), c);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    let s = r.save.run;
    const now = step(inHub(), { type: 'rest' }, c);
    s = step(s, { type: 'rest' }, c);
    s = step(s, { type: 'baseAction', action: 'cook' }, c);
    addTime(ctxOf(s), 24 * 60);
    startEvent(ctxOf(s), c.events.find((e) => e.kind === 'shade')!);
    for (const k of LATER) expect(s.stats[k], k).toBeUndefined();
    // 記録がなくても、ゲームの進み方は変わらない
    expect(step(old(inHub()), { type: 'rest' }, c)).toEqual(old(now));
    s.stats.kills = 4;
    const end = over(s, 'defeat', 'ED08');
    const main = recordMain(end, c);
    expect(value(main, '最後の絶望値')).toContain(`最高 ${NO_RECORD}`);
    expect(value(main, '倒した感染者')).toBe('記録なし（人間と合わせて4人）');
    expect(value(main, '手にかけた人間')).toBe(NO_RECORD);
    expect(value(main, '口にした食料・水')).toBe(NO_RECORD);
    // 1人も倒していなければ、感染者も0人だと分かる
    expect(value(recordMain({ ...end, stats: { ...end.stats, kills: 0 } }, c), '倒した感染者')).toBe('0人');
    const more = recordMore(end, c).rows;
    expect(value(more, '影との遭遇')).toBe(NO_RECORD);
    expect(value(more, '飢えと渇き')).toBe(NO_RECORD);
  });

  it('記録が数でないデータは読み込まない', () => {
    const s = inHub();
    const bad = { ...s, stats: { ...s.stats, food: 'たくさん' } };
    expect(parseSave(JSON.parse(JSON.stringify(wrapRun(bad as unknown as RunState))), c).ok).toBe(false);
  });
});

describe('記録の表', () => {
  it('生きのびた時間', () => {
    expect([0, 40, 60, 1440, 1440 * 2 + 7 * 60 + 59].map(survivedText)).toEqual(['0分', '40分', '1時間', '1日', '2日と7時間']);
  });

  it('手にかけた人間は、0人なら出さない。点数やランクはない', () => {
    const s = over(inHub(), 'defeat', 'ED08');
    expect(value(recordMain(s, c), '手にかけた人間')).toBeUndefined();
    s.stats.humans = 1;
    expect(value(recordMain(s, c), '手にかけた人間')).toBe('1人');
    expect(JSON.stringify([recordMain(s, c), recordMore(s, c)])).not.toMatch(/点数|スコア|ランク|ダメージ/);
  });

  it('仲間は名前で、いた人と帰ってこなかった人を分ける（噛まれて、まだ去っていない人は、いた人）', () => {
    const s = over(inHub(), 'defeat', 'ED08');
    expect(value(recordMain(s, c), '一緒にいた仲間')).toBe('なし');
    const ids = c.companions.map((x) => x.id);
    const name = (i: number): string => c.companions[i]!.name;
    s.companions = [mate(ids[0]!), mate(ids[1]!, 'bitten'), mate(ids[2]!, 'left'), mate(ids[3]!, 'lost')];
    expect(value(recordMain(s, c), '一緒にいた仲間')).toBe(`${name(0)}、${name(1)}`);
    expect(value(recordMore(s, c).rows, '帰ってこなかった仲間')).toBe(`${name(2)}（去った）、${name(3)}（感染した）`);
  });

  it('最後の場所：脱出は通った道、倒れた時は場所。脱出の途中で倒れたら、拠点とは書かない', () => {
    const s = inHub();
    expect(value(recordMain(over(s, 'clear', 'ED03', 'north'), c), '通った道')).toBe('北橋');
    expect(lastPlace(over({ ...s, locationId: 'shopping' }, 'defeat', 'ED08'), c)).toBe('商店街');
    // 橋の上で倒れた
    const onRoad = inHub();
    startEvent(ctxOf(onRoad), c.events.find((e) => e.id === 'ev_escape_north')!);
    onRoad.player.hp = 0;
    checkDefeat(ctxOf(onRoad));
    expect(value(recordMain(onRoad, c), '最後の場所')).toBe('北橋（脱出の途中）');
    // 走り出してすぐ、失血で倒れた
    const leaving = inHub();
    leaving.vehicle.repaired = true;
    leaving.player.hp = 1;
    leaving.clock += 60 - (leaving.clock % 60) - 10;
    leaving.player.conditions = [{ id: 'bleeding', rests: 0 }];
    const dead = step(leaving, { type: 'escape', routeId: 'south' }, c);
    expect(dead.outcome).toEqual({ kind: 'defeat', endingId: 'ED08', routeId: 'south' });
  });
});

describe('結末の絵と文', () => {
  it('結末ごとに絵の名前がある。都市陥落は、5人それぞれの絵もある', () => {
    expect(new Set(c.endings.map((e) => e.illust)).size).toBe(9);
    expect(Object.keys(c.endings.find((e) => e.id === 'ED06')!.characterIllust!).sort()).toEqual(c.characters.map((x) => x.id).sort());
  });

  it('絵がまだなくても、文は全部読める。1枚ずつ足せる', () => {
    for (const e of c.endings) {
      const s = over(inHub(), e.kind, e.id);
      expect(endingPages(s, c, none).every((p) => p.illust === null), e.id).toBe(true);
      expect(endingPages(s, c, none).map((p) => p.text).join('\n\n')).toBe(endingText(e, 'aoi', []));
      expect(endingPages(s, c, (id) => id === e.illust).every((p) => p.illust === e.illust), e.id).toBe(true);
    }
  });

  it('都市陥落：キャラの絵があれば先に見せ、締めの文で共通の絵に切りかえる', () => {
    const s = over(inHub(), 'defeat', 'ED06');
    const pages = endingPages(s, c, all);
    expect(pages.at(-1)).toMatchObject({ illust: 'ed_city' });
    expect(pages.at(-1)!.text).toContain('ひとつの群れになった');
    expect(new Set(pages.slice(0, -1).map((p) => p.illust))).toEqual(new Set(['ed_city_aoi']));
  });

  it('全員で：仲間の台詞を先に読み、眠っている絵は、そのあとの文で出す', () => {
    const [a, b] = c.companions;
    const s = over({ ...inHub(), companions: [mate(a!.id), mate(b!.id)] }, 'clear', 'ED02', 'north');
    expect(endingPages(s, c, all).map((p) => p.illust)).toEqual([null, null, 'ed_together']);
    // 絵にも「二人」と描く。同乗枠が2人でない車を足すときは、絵と文を見直す
    for (const v of c.vehicles) expect(v.seats, v.id).toBe(2);
  });

  it('仲間の台詞は、助手席でも後部座席でも通じる（ひとりなら助手席、ふたりなら後部座席にいる）', () => {
    for (const x of c.companions) expect(x.escapeLine, x.id).not.toMatch(/助手席|後部座席|後ろの席/);
  });

  it('去った仲間は、結末に出てこない', () => {
    const [a, b] = c.companions;
    const s = over({ ...inHub(), companions: [mate(a!.id), mate(b!.id, 'lost')] }, 'clear', 'ED01', 'north');
    const text = endingPages(s, c, all).map((p) => p.text).join('\n');
    expect(text).toContain(a!.name);
    expect(text).not.toContain(b!.name);
  });
});
