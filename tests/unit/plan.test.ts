/** 脱出計画と活路の見せ方：見つけるまでは、手帳の文だけ。見つけたら、部品の名前と題名 */
import { describe, expect, it } from 'vitest';
import { byId } from '../../src/core/content';
import { availableQuestStages, newRun, questFound, startEvent, step, visibleChoices } from '../../src/core/engine';
import type { RunState } from '../../src/core/types';
import { foundTitle, pathCommand, pathsLabel, planCount, planRows } from '../../src/ui/plan';
import { recordMore } from '../../src/ui/result';
import { Rng } from '../../src/core/rng';
import { BASE_CONTENT as c } from './fixtures';

const fresh = (): RunState => newRun(c, 'aoi', 'aoi_a', 1);
const quest = (s: RunState, id: string) => s.quests.find((q) => q.questId === id)!;

/** 最初の場面に着いた状態から、ある選択肢を選ぶ */
const choose = (s: RunState, questId: string, label: RegExp): RunState => {
  const x = structuredClone(s);
  x.currentQuestId = questId;
  startEvent({ s: x, c, rng: Rng.fromState(x.rng), changes: [] }, byId(c.events, byId(c.quests, questId).stages[0]!.eventId));
  return step(x, { type: 'choose', choiceId: visibleChoices(x, c).find((y) => label.test(y.label))!.id }, c);
};

describe('脱出計画', () => {
  it('始めたばかりなら、どの行にも題名と部品の名前が出ない。手帳の文だけ', () => {
    const s = fresh();
    const rows = planRows(s, c);
    expect(rows).toHaveLength(6);
    for (const r of rows.slice(0, 5)) {
      const q = byId(c.quests, r.quest!.questId);
      expect(r).toMatchObject({ found: false, part: null, text: q.note, done: false });
      expect(r.text).not.toContain(q.title);
      expect(foundTitle(s, c, q.id)).toBeNull();
    }
    expect(rows[5]!.text).toMatch(/を直す$/);
    expect(planCount(s, c)).toBe('部品 0／5');
  });

  it('最初の場面を終えると見つかり、部品の名前と題名を1回だけ知らせる', () => {
    const s = choose(fresh(), 'q_garage', /裏口から/);
    const text = JSON.stringify(s);
    expect(questFound(c, quest(s, 'q_garage'))).toBe(true);
    expect(text.split('活路を見つけた：ファンベルト「閉ざされたガレージ」')).toHaveLength(2);
    const row = planRows(s, c).find((r) => r.quest?.questId === 'q_garage')!;
    expect(row).toMatchObject({ found: true, part: 'ファンベルト', text: '閉ざされたガレージ' });
  });

  it('寄り道を知ったときも見つかる。活路の知らせが先', () => {
    const s = choose(fresh(), 'q_bus', /時刻表/);
    expect(quest(s, 'q_bus').stageId).toBe('b1');
    const text = JSON.stringify(s);
    const a = text.indexOf('活路を見つけた：タイヤ「動かないバス」');
    expect(a).toBeGreaterThan(0);
    expect(text.indexOf('寄り道「運転士の日報」を見つけた')).toBeGreaterThan(a);
  });

  it('見つけたかどうかは進み具合から決まり、セーブに項目を足さない', () => {
    const q = quest(fresh(), 'q_garage');
    expect(Object.keys(q).sort()).toEqual(['done', 'endingId', 'questId', 'stageId', 'sub', 'subStageId']);
    expect(questFound(c, { ...q, stageId: 'a3' })).toBe(true);
    expect(questFound(c, { ...q, stageId: null, done: true })).toBe(true);
  });

  it('ボタンの文字：その場なら「先へ進む」、離れていれば「活路へ向かう」', () => {
    const s = fresh();
    const st = availableQuestStages(s, c).find((x) => x.questId === 'q_garage')!;
    expect(pathCommand(st, true)).toBe('先へ進む：老人の家へ向かう');
    expect(pathCommand(st, false)).toBe('活路へ向かう：老人の家へ向かう');
    expect(pathCommand({ ...st, sub: true }, true)).toMatch(/^［寄り道］先へ進む：/);
    expect(pathCommand({ ...st, sub: true }, false)).toMatch(/^寄り道へ向かう：/);
    expect(pathsLabel(s, c, [st], 'x')).toBe('行き先 1つ・x');
    expect(pathsLabel(s, c, [], 'x')).toBe('まだ活路は見えない');
    expect(pathsLabel({ ...s, parts: c.parts.map((p) => p.id) }, c, [], 'x')).toBe('部品はそろった');
  });

  it('記録の表でも、見つけていない活路は手帳の文だけ', () => {
    const { quests } = recordMore(fresh(), c);
    for (const [i, q] of fresh().quests.entries()) expect(quests[i]).toMatchObject({ label: byId(c.quests, q.questId).note, value: '見つけられなかった' });
  });
});

describe('画面に出る呼び名', () => {
  it('データとコードの文字列に、前の呼び名（依頼・クエスト・サブ）が残っていない', () => {
    const files = import.meta.glob(['../../data/**/*.json', '../../src/ui/**/*.ts', '../../src/core/**/*.ts'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
    expect(Object.keys(files).length).toBeGreaterThan(50);
    const left: string[] = [];
    for (const [file, raw] of Object.entries(files)) {
      const code = raw.replace(/\/\*[\s\S]*?\*\//g, '');
      for (const line of code.split('\n')) {
        // 注釈と、画面に出ない作り手向けのエラーは数えない
        const t = line.replace(/(^|\s)\/\/.*$/, '').replaceAll('リクエスト', '');
        if (/throw new Error\(/.test(t)) continue;
        if (/依頼|クエスト|サブ(?!タイトル)|本編/.test(t)) left.push(`${file}: ${t.trim()}`);
      }
    }
    expect(left).toEqual([]);
  });
});
