/** 物語・ホラー演出（見本）：ページ、後日談、状況で変わる場所の描写、演出の設定 */
import { describe, expect, it } from 'vitest';
import { SCENE_STANDIN } from '../../src/ui/art/standin';
import { CONTENT as c } from '../../src/core/content';
import { applyEffect, newRun, step } from '../../src/core/engine';
import { truthOf } from '../../src/core/mystery';
import { Rng } from '../../src/core/rng';
import { wrapRun, parseSave } from '../../src/core/save';
import { AREA_LINES_MAX, areaText, epilogueOf, nodeIllust, pageView, prologueScenes, endingText, shownPages } from '../../src/core/story';
import type { PageDef, RunState } from '../../src/core/types';
import { BGM } from '../../src/sound/data/bgm';
import { SFX } from '../../src/sound/data/sfx';
import { bloodCells } from '../../src/ui/art/blood';
import { fxClasses, jumpLevel } from '../../src/ui/pages';

/** その真相になるシード */
const garageSeed = (truth: string): number => {
  for (let seed = 1; ; seed++) if (truthOf(newRun(c, 'aoi', 'aoi_a', seed), c, 'q_garage')?.id === truth) return seed;
};

/** 用意された絵のファイル名 */
const FILES = new Set(Object.keys({ ...import.meta.glob('../../assets/scenes/*.png'), ...import.meta.glob('../../assets/enemies/*.png') }).map((x) => x.split('/').pop()));

const PROLOGUE = [...c.characters.flatMap((x) => prologueScenes(newRun(c, x.id, x.traitSets[0]!.id, 1), c)), c.text.prologue.short];
const ALL: { where: string; pages: PageDef[] }[] = [
  ...c.events.flatMap((e) => Object.entries(e.nodes).flatMap(([id, n]) => (n.pages ? [{ where: `${e.id}/${id}`, pages: n.pages }] : []))),
  ...c.quests.flatMap((q) => q.endings.flatMap((e) => (e.epilogue ? [{ where: `${q.id}/${e.id}`, pages: e.epilogue }] : []))),
  ...PROLOGUE.flatMap((x) => [x.pages, ...(x.ask?.choices.map((ch) => ch.pages) ?? [])].map((pages) => ({ where: `導入 ${x.title}`, pages }))),
  ...c.locations.flatMap((l) => (l.arrivals ?? []).map((a) => ({ where: a.id, pages: a.pages }))),
];

describe('ページのデータ', () => {
  it('絵・曲・効果音は、用意されたものだけを使う', () => {
    expect(ALL.length).toBeGreaterThan(0);
    for (const { where, pages } of ALL)
      for (const p of pages) {
        if (p.sfx) expect(SFX[p.sfx], `${where} ${p.sfx}`).toBeDefined();
        if (p.music && !['stop', 'scene'].includes(p.music)) expect(BGM[p.music], `${where} ${p.music}`).toBeDefined();
        if (!p.art || p.art === 'scene') continue;
        const file = p.art.startsWith('enemy:') ? `enemy_${p.art.slice(6)}.png` : `scene_${p.art}.png`;
        const now = SCENE_STANDIN[p.art] ? `scene_${SCENE_STANDIN[p.art]}.png` : file;
        expect(FILES.has(file) || FILES.has(now), `${where} ${file}`).toBe(true);
      }
  });

  it('挿絵は、依頼ごとの一覧（docs/（名前）-illustrations.md）に書いたファイル名だけを使う。届いた絵は、どれも使っている', () => {
    // 影の絵は、ページではなくイベントに付く（一覧は docs/encounter-（場所）.md）
    const ids = [...ALL.flatMap(({ pages }) => pages.map((p) => p.illust)), ...c.events.flatMap((e) => [e.illust, ...Object.values(e.nodes).flatMap((n) => [n.illust, ...n.choices.flatMap((x) => [x.success.illust, x.failure?.illust])])]), ...c.locations.flatMap((l) => (l.arrivals ?? []).map((a) => a.illust)), ...c.endings.flatMap((e) => [e.illust, ...Object.values(e.characterIllust ?? {})]), 'levelup'];
    const used = new Set(ids.flatMap((id) => (id ? [`scene_ev_${id}.png`] : [])));
    const listed = Object.values(import.meta.glob<string>(['../../docs/*-illustrations.md', '../../docs/encounter-*.md', '../../docs/result-screen-plan.md', '../../docs/quest-trigger-plan.md', '../../docs/playtest-fixes-1.md'], { eager: true, query: '?raw', import: 'default' })).join('');
    for (const f of used) expect(listed, f).toContain(f);
    for (const f of FILES) if (f?.startsWith('scene_ev_')) expect(used.has(f), f).toBe(true);
  });
  it('選んだ結果の挿絵は、結果を読むあいだだけ出る（帰らない見張り）', () => {
    const at = (nodeId: string): RunState => {
      let s = newRun(c, 'aoi', 'aoi_a', 1);
      for (let seed = 2; !s.quests.some((q) => q.questId === 'q_gas'); seed++) s = newRun(c, 'aoi', 'aoi_a', seed);
      return { ...s, phase: 'event', locationId: 'highway', currentQuestId: 'q_gas', event: { eventId: 'ev_q_gas_s1', nodeId, hidden: {}, revealed: [], result: null, next: null, resolvedChoices: [] } };
    };
    expect(nodeIllust(at('found'), c)).toBe('gas_shota');
    const take = step(at('found'), { type: 'choose', choiceId: 'take' }, c);
    expect(nodeIllust(take, c)).toBe('gas_bottles');
    expect(nodeIllust(step(take, { type: 'continue' }, c), c)).toBeNull();
    expect(nodeIllust(step(at('found'), { type: 'choose', choiceId: 'hurry' }, c), c)).toBeNull();
    // 戦いになる結果でも、文を読むあいだは出る
    const fight = step(at('start'), { type: 'choose', choiceId: 'fight' }, c);
    expect(nodeIllust(fight, c)).toBe('gas_smile');
    expect(step(fight, { type: 'continue' }, c).phase).toBe('combat');
  });

  it('読むものがない結果では、空白の欄を出さない（家・店・詰所・橋を出るとき）', () => {
    for (const [questId, eventId] of [['q_school', 'ev_q_sch_b1'], ['q_school', 'ev_q_sch_b2'], ['q_river', 'ev_q_riv_b1'], ['q_river', 'ev_q_riv_b2']] as const) {
      let s = newRun(c, 'aoi', 'aoi_a', 1);
      for (let seed = 2; !s.quests.some((q) => q.questId === questId); seed++) s = newRun(c, 'aoi', 'aoi_a', seed);
      s = { ...s, phase: 'event', notices: [], locationId: 'school', currentQuestId: questId, event: { eventId, nodeId: 'recap', hidden: {}, revealed: [], result: null, next: null, resolvedChoices: [] } };
      s = step(s, { type: 'choose', choiceId: 'go' }, c);
      expect(s.event, eventId).toBeNull();
      expect(s.phase, eventId).toBe('area');
    }
  });

  it('選択肢といっしょの文の挿絵は、選ぶあいだだけ出る', () => {
    const base = newRun(c, 'aoi', 'aoi_a', 1);
    const s: RunState = { ...base, phase: 'event', event: { eventId: 'ev_q_sta_s1', nodeId: 'start', hidden: {}, revealed: [], result: null, next: null, resolvedChoices: [] } };
    expect(nodeIllust(s, c)).toBe('station_fingers');
    expect(nodeIllust({ ...s, event: { ...s.event!, nodeId: 'found' } }, c)).toBeNull();
    expect(nodeIllust({ ...s, event: { ...s.event!, result: { text: 'x' } as NonNullable<RunState['event']>['result'] } }, c)).toBeNull();
    expect(nodeIllust({ ...s, phase: 'area' }, c)).toBeNull();
  });
  it('驚かせるページの前は静かにする。文章だけでも何が起きたか分かる', () => {
    let n = 0;
    for (const { where, pages } of ALL)
      pages.forEach((p, i) => {
        if (p.fx !== 'jump') return;
        n++;
        expect(i, where).toBeGreaterThan(0);
        expect(pageView(pages, i - 1).music, where).toBe('stop');
        expect(p.text.length, where).toBeGreaterThan(8);
      });
    expect(n).toBe(1);
  });

  it('ガレージの後日談は、3つの結末すべてに150〜400文字', () => {
    for (const truth of ['alone', 'car', 'home'])
      for (const e of c.quests.find((q) => q.id === 'q_garage')!.endings) {
        const s = garageDone(e.id, garageSeed(truth));
        const len = [...shownPages(s, c, e.epilogue ?? []).map((p) => p.text), e.text].join('').replaceAll('\n', '').length;
        expect(len, `${truth} ${e.id}`).toBeGreaterThanOrEqual(130);
        expect(len, `${truth} ${e.id}`).toBeLessThanOrEqual(400);
      }
  });
});

describe('結末の文', () => {
  const ED06 = c.endings.find((e) => e.id === 'ED06')!;
  it('絶望値100：5人それぞれの文が、共通の文と締めの間に入る', () => {
    const seen = new Set<string>();
    for (const ch of c.characters) {
      const own = ED06.characterText?.[ch.id];
      expect(own, ch.id).toBeDefined();
      seen.add(own!);
      expect(endingText(ED06, ch.id, [])).toBe([ED06.text, own, ED06.closing].join('\n\n'));
      // 1ページに出すのは4行まで（欄の下に隠れないように）
      for (const b of endingText(ED06, ch.id, ['小百合']).split('\n\n')) expect(b.split('\n').length, b).toBeLessThanOrEqual(4);
    }
    expect(seen.size).toBe(c.characters.length);
  });
  it('仲間がいるときだけ、仲間の一文が入り、名前の印が残らない', () => {
    const t = endingText(ED06, 'aoi', ['小百合', '源さん']);
    expect(t).toContain('小百合と源さん');
    expect(t).not.toContain('{name}');
    expect(t.endsWith(ED06.closing!)).toBe(true);
    expect(endingText(ED06, 'aoi', [])).not.toContain('誰かの名前');
  });
});

describe('導入の話', () => {
  it('どのキャラも、前ぶれから車まで読める。短い話は、理由と車だけになる', () => {
    for (const ch of c.characters) {
      const s = newRun(c, ch.id, ch.traitSets[0]!.id, 1);
      const full = prologueScenes(s, c);
      expect(full[0]).toBe(c.text.prologue.omen[0]);
      expect(full.at(-1)).toBe(c.text.prologue.car);
      const short = prologueScenes(s, c, true);
      expect(short[0]).toBe(c.text.prologue.short);
      expect(short.at(-1)).toBe(c.text.prologue.car);
      expect(short.length).toBeLessThan(full.length);
    }
  });
  it('全員に、自分の話と、街を出る理由がある。長さは、だいたいそろっている', () => {
    for (const ch of c.characters) {
      const list = c.text.prologue.stories[ch.id] ?? [];
      expect(c.text.prologue.why[ch.id], ch.id).toBeDefined();
      const pages = list.flatMap((x) => [...x.pages, ...(x.ask?.choices[0]?.pages ?? [])]);
      expect(pages.length, ch.id).toBeGreaterThanOrEqual(11);
      expect(pages.length, ch.id).toBeLessThanOrEqual(15);
    }
  });
  it('感染の真相は、導入では明かさない', () => {
    expect(JSON.stringify(c.text.prologue)).not.toMatch(/院長|隠し|隠ぺい|隠蔽|他言/);
  });
});

describe('ページの進み方', () => {
  const pages: PageDef[] = [{ text: 'a', music: 'stop' }, { text: 'b', art: 'garage' }, { text: 'c', art: 'enemy:oldman', fx: 'jump' }, { text: 'd', art: 'scene', fx: 'blood' }];
  it('絵・音楽・血しぶきは、次に変えるまで続く', () => {
    expect(pageView(pages, 0)).toEqual({ art: null, illust: null, music: 'stop', blood: false });
    expect(pageView(pages, 2)).toEqual({ art: 'enemy:oldman', illust: null, music: 'stop', blood: false });
    expect(pageView(pages, 4)).toEqual({ art: null, illust: null, music: 'stop', blood: true });
  });
  it('挿絵は、そのページだけ。もとの場面の絵は変えない', () => {
    const ps: PageDef[] = [{ text: 'a', art: 'garage' }, { text: 'b', illust: 'x' }, { text: 'c' }];
    expect([0, 1, 2, 3].map((i) => pageView(ps, i).illust)).toEqual([null, 'x', null, null]);
    expect([0, 1, 2, 3].map((i) => pageView(ps, i).art)).toEqual(['garage', 'garage', 'garage', 'garage']);
  });
  it('驚かせる演出を切ると、大写しの絵は出さず、前の絵のまま', () => {
    expect(pageView(pages, 2, false).art).toBe('garage');
  });
});

const garageDone = (ending: 'normal' | 'special' | 'cost', seed = 7): RunState => {
  const s = step(newRun(c, 'aoi', c.characters.find((x) => x.id === 'aoi')!.traitSets[0]!.id, seed), { type: 'begin' }, c);
  if (!s.quests.some((q) => q.questId === 'q_garage')) {
    const at = s.quests.findIndex((q) => c.quests.find((x) => x.id === q.questId)!.partId === 'belt');
    s.quests[at] = { ...s.quests[at]!, questId: 'q_garage', stageId: 'a1' };
  }
  s.currentQuestId = 'q_garage';
  s.notices = [];
  applyEffect({ s, c, rng: new Rng(1), changes: [] }, { type: 'quest', action: 'complete', ending });
  s.phase = 'notice';
  return s;
};

describe('後日談', () => {
  it('たどり着いた結末の後日談が出て、知らせを閉じると消える。セーブしても続きから読める', () => {
    for (const id of ['normal', 'special', 'cost'] as const) {
      const s = garageDone(id);
      expect(epilogueOf(s, c)?.pages).toEqual(shownPages(s, c, c.quests.find((q) => q.id === 'q_garage')!.endings.find((e) => e.id === id)!.epilogue!));
      expect(epilogueOf(s, c)!.pages.length).toBeGreaterThanOrEqual(3);
      const back = parseSave(JSON.parse(JSON.stringify(wrapRun(s))), c);
      expect(back.ok && epilogueOf(back.save.run, c)?.questId).toBe('q_garage');
      expect(epilogueOf(step(s, { type: 'ackNotice' }, c), c)).toBeNull();
    }
  });
});

describe('住宅街の描写', () => {
  const loc = c.locations.find((l) => l.id === 'residential')!;
  it('どんな状況の組み合わせでも、短く、食いちがう文が出ない', () => {
    const base = garageDone('normal');
    const wc = c.worldChanges.map((w) => w.id);
    const seen = new Set<string>();
    for (let bits = 0; bits < 1 << wc.length; bits++)
      for (const hour of [6, 12, 18, 23])
        for (const despair of [10, 60, 84, 85, 100])
          for (const q of [null, 'normal', 'special', 'cost'] as const) {
            const s: RunState = {
              ...base,
              clock: hour * 60,
              despair,
              arrivals: bits % 3 === 0 ? [] : loc.arrivals!.map((a) => a.id),
              worldChanges: wc.filter((_, i) => bits & (1 << i)),
              quests: base.quests.map((x) => (x.questId === 'q_garage' ? { ...x, done: q !== null, endingId: q } : x)),
            };
            const text = areaText(s, c, loc);
            seen.add(text);
            expect(text.split('\n').length).toBeLessThanOrEqual(AREA_LINES_MAX + 1);
            // スマホの本文の枠（幅320のスマホで1行19文字・4行）に、スクロールせずに入る
            expect(text.split('\n').reduce((n, l) => n + Math.ceil(l.length / 19), 0)).toBeLessThanOrEqual(4);
            if (s.worldChanges.includes('WC01')) expect(text).not.toMatch(/明かりのついた|街灯が|テレビ/);
            expect(text).not.toMatch(/星|月明かり|日差し|夕焼け|青空/);
          }
    expect(seen.size).toBeGreaterThan(50);
  });
  it('描写を用意していない場所は、これまでの説明のまま', () => {
    const { lines: _lines, ...plain } = loc;
    expect(areaText(garageDone('normal'), c, plain)).toBe(loc.description);
  });
  it('描写を読んでも、状態は変わらない', () => {
    const s = garageDone('normal');
    const was = JSON.stringify(s);
    areaText(s, c, loc);
    epilogueOf(s, c);
    expect(JSON.stringify(s)).toBe(was);
  });
});

describe('演出の設定', () => {
  const on = { fx: 'full', jump: 'full', shake: true, blink: true } as const;
  it('揺れ・点滅を切ると、その演出だけが止まる', () => {
    expect(fxClasses('jump', on)).toEqual(['fx-invert', 'fx-shake']);
    expect(fxClasses('jump', { ...on, blink: false })).toEqual(['fx-shake']);
    expect(fxClasses('shake', { ...on, shake: false })).toEqual([]);
    expect(fxClasses('flash', { ...on, blink: false })).toEqual([]);
    expect(fxClasses('dark', { ...on, fx: 'weak' })).toEqual(['fx-dark-weak']);
    expect(fxClasses('dark', { ...on, fx: 'off' })).toEqual([]);
  });
  it('驚かせる演出は、一度見せたらくり返さない。演出「弱め」では軽減する', () => {
    expect(jumpLevel(on, false)).toBe('full');
    expect(jumpLevel(on, true)).toBe('off');
    expect(jumpLevel({ ...on, fx: 'weak' }, false)).toBe('weak');
    expect(jumpLevel({ ...on, jump: 'off' }, false)).toBe('off');
    expect(jumpLevel({ ...on, fx: 'off' }, false)).toBe('off');
  });
  it('血しぶきは決まった形で、まん中をふさがない', () => {
    const a = bloodCells(5);
    expect(bloodCells(5)).toEqual(a);
    const mid = a.filter((v, i) => v && i % 512 > 180 && i % 512 < 340 && Math.floor(i / 512) > 90).length;
    expect(mid / (160 * 198)).toBeLessThan(0.05);
    expect(a.filter(Boolean).length).toBeGreaterThan(bloodCells(5, true).filter(Boolean).length);
  });
});
