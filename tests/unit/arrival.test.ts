import { describe, expect, it } from 'vitest';
import { CONTENT as c } from '../../src/core/content';
import { newRun, step } from '../../src/core/engine';
import { parseSave, wrapRun } from '../../src/core/save';
import { AREA_LINES_MAX, areaText, arrivalIllust, arrivalOf, pickArrival, shownPages } from '../../src/core/story';
import type { RunState } from '../../src/core/types';
import { shadesSeen } from './fixtures';

const shop = c.locations.find((l) => l.id === 'shopping')!;
/** 着いた時の場面がある場所 */
const PLACES = c.locations.filter((l) => l.arrivals);
const rows = (text: string): number => text.split('\n').reduce((n, l) => n + Math.max(1, Math.ceil(l.length / 19)), 0);

/** 拠点にいて、すぐ出かけられる状態 */
const atHub = (seed: number): RunState => {
  let s = step(newRun(c, 'aoi', 'aoi_a', seed), { type: 'begin' }, c);
  while (s.phase === 'notice') s = step(s, { type: 'ackNotice' }, c);
  return s;
};
const go = (s: RunState, to: string): RunState => step(s, { type: 'travel', to }, c);
/** 商店街に、遭遇せずに着く（ambush なら、着いてすぐ戦闘になる。影の前置きは、もう全部見たことにする） */
const arrive = (ambush = false, tweak: Partial<RunState> = {}): RunState => {
  for (let seed = 1; seed <= 1000; seed++) {
    const s = go({ ...atHub(seed), eventCounts: shadesSeen('shopping'), ...tweak }, 'shopping');
    if (s.phase === (ambush ? 'combat' : 'area')) return s;
  }
  throw new Error('望んだ着き方にならない');
};

describe('着いた時の場面', () => {
  it('初めて着くと場面が出て、読み終わると結びの文になり、もう出ない', () => {
    const s = arrive();
    expect(arrivalOf(s, c)?.id).toBe('shop_first');
    const end = step(s, { type: 'arrive' }, c);
    expect(arrivalOf(end, c)).toBeNull();
    expect(end.arrivals).toEqual(['shop_first']);
    expect(end.lastResult?.text).toBe(shop.arrivals![0]!.text);
    // 移動で変わったことの一覧は、残っている
    expect(end.lastResult?.changes).toEqual(s.lastResult?.changes);
    expect(end.clock).toBe(s.clock);
    expect(end.rng).toEqual(s.rng);
    expect(pickArrival(end, c, shop)).toBeNull();
  });
  it('結びの文を出しているあいだは挿絵を出し、次の行動をすると、場所の絵に戻る', () => {
    const s = arrive();
    expect(arrivalIllust(s, c)).toBeNull();
    const end = step(s, { type: 'arrive' }, c);
    expect(arrivalIllust(end, c)).toBe('shop_steps_in');
    expect(arrivalIllust(step(end, { type: 'explore', careful: true }, c), c)).toBeNull();
    expect(arrivalIllust({ ...end, locationId: 'residential' }, c)).toBeNull();
  });
  it('2回目は「着いた。」ではなく、場所の描写を出す', () => {
    const s = arrive(false, { arrivals: ['shop_first'] });
    expect(arrivalOf(s, c)).toBeNull();
    expect(s.lastResult?.text).toBe('');
  });
  it('着いてすぐ遭遇したら、場面は戦闘のあとまで残る', () => {
    const s = arrive(true);
    expect(s.arriving).toBe('shop_first');
    // 実際に戦って勝ち、結果の画面を閉じると、場面が出る
    let f: RunState = { ...s, combat: { ...s.combat!, enemies: s.combat!.enemies.map((e) => ({ ...e, hp: 1 })) }, player: { ...s.player, stats: { ...s.player.stats, PER: 30, STR: 30 } } };
    for (let i = 0; i < 40 && f.phase === 'combat'; i++) {
      const target = f.combat!.enemies.find((e) => !e.dead)?.uid;
      f = f.combat!.over || !target ? step(f, { type: 'continue' }, c) : step({ ...f, player: { ...f.player, hp: 20, mind: 20 } }, { type: 'combatExecute', actions: [{ action: 'attack', target }] }, c);
    }
    while (f.phase === 'notice') f = step(f, { type: 'ackNotice' }, c);
    expect(f.phase).toBe('area');
    expect(arrivalOf(f, c)?.id).toBe('shop_first');
  });
  it('読まずに離れたら、次に来た時に出る', () => {
    const away = go(arrive(), 'base');
    expect(away.arriving).toBeNull();
    expect(away.arrivals ?? []).toEqual([]);
  });
  it('特売の声：停電で止まり、その次に来ると、また鳴っている', () => {
    const base = { ...atHub(1), locationId: 'shopping', worldChanges: ['WC01'] };
    expect(pickArrival({ ...base, arrivals: ['shop_first'] }, c, shop)?.id).toBe('shop_dark');
    expect(pickArrival({ ...base, arrivals: ['shop_first', 'shop_dark'] }, c, shop)?.id).toBe('shop_battery');
    expect(pickArrival(base, c, shop)?.id).toBe('shop_first_dark');
    expect(pickArrival({ ...base, arrivals: ['shop_first_dark'] }, c, shop)?.id).toBe('shop_battery');
    expect(pickArrival({ ...base, arrivals: ['shop_first_dark', 'shop_battery'] }, c, shop)).toBeNull();
  });
  it('用意されている崩壊には、どの場所でも、別々の場面がある', () => {
    expect(PLACES.length).toBeGreaterThanOrEqual(2);
    for (const l of PLACES) {
      const first = pickArrival({ ...atHub(1), locationId: l.id }, c, l)!.id;
      const ids = c.worldChanges.map((wc) => pickArrival({ ...atHub(1), locationId: l.id, worldChanges: [wc.id], arrivals: [first] }, c, l)?.id);
      expect(ids, l.id).not.toContain(undefined);
      expect(new Set(ids).size, l.id).toBe(c.worldChanges.length);
    }
  });
  it('回覧板：来るたびに先の家へ進み、最後は拠点の番になる', () => {
    const res = c.locations.find((l) => l.id === 'residential')!;
    let s: RunState = { ...atHub(1), locationId: 'residential' };
    const seen: string[] = [];
    for (let a = pickArrival(s, c, res); a; a = pickArrival(s, c, res)) {
      seen.push(a.id);
      s = { ...s, arrivals: [...(s.arrivals ?? []), a.id] };
    }
    expect(seen).toEqual(['res_first', 'res_board2', 'res_board3']);
    expect(res.arrivals!.at(-1)!.text).toContain('ガレージのある空き家');
  });
  it('途中でセーブしても続きから読める。前の版のセーブも読める', () => {
    const s = arrive();
    const back = parseSave(JSON.parse(JSON.stringify(wrapRun(s))), c);
    expect(back.ok && arrivalOf(back.save.run, c)?.id).toBe('shop_first');
    const { arriving: _a, arrivals: _b, ...old } = s;
    const was = parseSave(JSON.parse(JSON.stringify(wrapRun(old as RunState))), c);
    expect(was.ok && arrivalOf(was.save.run, c)).toBeNull();
  });
  it('どの時間帯・主人公でも、ページがあり、停電中に明かりのついた物を書かない', () => {
    for (const a of PLACES.flatMap((l) => l.arrivals!))
      for (const hour of [7, 12, 17, 22])
        for (const ch of c.characters)
          for (const dark of [false, true]) {
            const s0 = atHub(1);
            const s = { ...s0, clock: 1440 + hour * 60, worldChanges: dark ? ['WC01'] : [], player: { ...s0.player, characterId: ch.id } };
            const pages = shownPages(s, c, a.pages);
            expect(pages.length, a.id).toBeGreaterThanOrEqual(3);
            expect(pages.length, a.id).toBeLessThanOrEqual(9);
            // 停電の前にしか出ない場面は、停電中を調べない
            const beforeOnly = a.if?.some((x) => x.type === 'worldChange' && x.id === 'WC01' && !x.value);
            if (dark && !beforeOnly) expect(pages.map((p) => p.text).join(''), a.id).not.toMatch(/遠くの橋に、明かりが|工場の窓に、明かりが|自動販売機だけが|一つだけ明かりが|駅の明かりは、ついて|玄関の灯がついて|いくつかの窓に、明かりが|通りの明かりは、ついて/);
            if (a.id.endsWith('_first')) expect(pages.filter((p) => p.if?.some((x) => x.type === 'character')).length, ch.id).toBe(1);
            if (dark && a.id === 'shop_news') expect(pages.map((p) => p.text).join('')).not.toContain('砂嵐');
          }
  });
});

describe('場所の描写', () => {
  it('どの場所でも、どの組み合わせでも、3つまで・4行に入る', () => {
    for (const l of PLACES)
      for (const hour of [6, 12, 17, 22])
        for (const despair of [10, 60, 100])
          for (const wcs of [[], c.worldChanges.map((w) => w.id)])
            for (const arrivals of [[], l.arrivals!.map((a) => a.id)])
              for (const noise of [0, 6])
                for (let day = 0; day < 6; day++) {
                  const text = areaText({ ...atHub(1), locationId: l.id, clock: day * 1440 + hour * 60, despair, worldChanges: wcs, arrivals, areaNoise: { [l.id]: noise } }, c, l);
                  expect(rows(text), text).toBeLessThanOrEqual(4);
                }
  });
});

describe('商店街の描写', () => {
  const ids = shop.arrivals!.map((a) => a.id);
  it('どの組み合わせでも3つまで・4行に入り、停電中に明かりを書かない', () => {
    const seen = new Set<string>();
    for (const hour of [6, 9, 12, 15, 17, 22, 3])
      for (const despair of [10, 60, 85, 100])
        for (const wcs of [[], ['WC01'], ['WC10'], ['WC01', 'WC10', 'WC07']])
          for (const arrivals of [[], ids, ['shop_first'], ['shop_first', 'shop_water', 'shop_police']])
            for (const noise of [0, 6])
              for (const day of [0, 1, 2, 3, 4]) {
                const s = { ...atHub(1), locationId: 'shopping', clock: day * 1440 + hour * 60, despair, worldChanges: wcs, arrivals, areaNoise: { shopping: noise } };
                const text = areaText(s, c, shop);
                seen.add(text);
                expect(rows(text), text).toBeLessThanOrEqual(4);
                expect(text.split('\n').length).toBeLessThanOrEqual(AREA_LINES_MAX + 1);
                if (wcs.includes('WC01')) expect(text).not.toMatch(/明かりがついた|明かりが、床|低くうなって/);
                // 足音の文は、本当に遭遇しやすいときだけ
                expect(/足音がする/.test(text)).toBe(noise >= 4 || wcs.includes('WC10'));
                expect(areaText(s, c, shop)).toBe(text);
              }
    expect(seen.size).toBeGreaterThan(80);
  });
  it('用意した文は、すべてどこかで出る', () => {
    const left = new Set(shop.lines!.map((l) => l.text));
    const quest = (endingId: 'normal' | 'special' | 'cost' | null): RunState['quests'] => [{ ...atHub(1).quests[0]!, questId: 'q_delivery', done: endingId !== null, endingId }];
    for (const q of [undefined, null, 'normal', 'special', 'cost'] as const)
      for (const hour of [6, 12, 17, 22])
        for (const despair of [10, 70, 90])
          for (const wcs of [[], ['WC01'], ['WC10']])
            for (const arrivals of [[], ['shop_first'], ['shop_first', 'shop_dark', 'shop_battery'], ids])
              for (const noise of [0, 6])
                for (let day = 0; day < 8; day++) {
                  const s = { ...atHub(1), locationId: 'shopping', clock: day * 1440 + hour * 60, despair, worldChanges: wcs, arrivals, areaNoise: { shopping: noise }, quests: q === undefined ? [] : quest(q) };
                  const text = areaText(s, c, shop);
                  for (const l of left) if (text.includes(l)) left.delete(l);
                }
    expect([...left]).toEqual([]);
  });
});
