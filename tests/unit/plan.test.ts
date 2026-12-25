/** 脱出計画と活路の見せ方：見つけるまでは、手帳の文だけ。見つけたら、題名と部品の名前 */
import { describe, expect, it } from 'vitest';
import { byId } from '../../src/core/content';
import { availableQuestStages, newRun } from '../../src/core/engine';
import type { RunState } from '../../src/core/types';
import { areaMarks, areaName, foundTitle, noteLine, pathCommand, pathsLabel, planCount, planRows } from '../../src/ui/plan';
import { recordMore } from '../../src/ui/result';
import { BASE_CONTENT as c, foundRun } from './fixtures';

const fresh = (): RunState => newRun(c, 'aoi', 'aoi_a', 1);
const quest = (s: RunState, id: string) => s.quests.find((q) => q.questId === id)!;

describe('脱出計画', () => {
  it('始めたばかりなら、どの行にも題名が出ない。場所の名前と、部品のありそうな訳を書いた手帳の文だけ', () => {
    const s = fresh();
    const rows = planRows(s, c);
    expect(rows).toHaveLength(6);
    for (const r of rows.slice(0, 5)) {
      const q = byId(c.quests, r.quest!.questId);
      expect(r).toMatchObject({ found: false, area: areaName(c, q.area), part: null, text: q.note, done: false });
      expect(r.text).not.toContain(q.title);
      expect(foundTitle(s, c, q.id)).toBeNull();
    }
    expect(rows[5]!.text).toMatch(/を直す$/);
    expect(planCount(s, c)).toBe('部品 0／5');
  });

  it('見つけると、部品の名前と題名に変わる。場所の名前は出さない', () => {
    const s = foundRun(c, 'aoi', 'aoi_a', 1);
    const row = planRows(s, c).find((r) => r.quest?.questId === 'q_garage')!;
    expect(row).toMatchObject({ found: true, area: null, part: 'ファンベルト', text: '閉ざされたガレージ' });
  });

  it('地図の印：見つけるまでは「？」、行けるようになったら「！」。両方あれば「！」', () => {
    const s = fresh();
    expect(new Set(areaMarks(s, c).values())).toEqual(new Set(['？']));
    expect(areaMarks(s, c).get('residential')).toBe('？');
    delete quest(s, 'q_garage').lead;
    expect(areaMarks(s, c).get('residential')).toBe('！');
    // 幹線道路には2本（動かないバス・最後の給油）。片方だけ見つけても「！」
    delete quest(s, 'q_bus').lead;
    expect(areaMarks(s, c).get('highway')).toBe('！');
  });

  it('ボタンの文字：その場なら「先へ進む」、離れていれば「活路へ向かう」', () => {
    const s = foundRun(c, 'aoi', 'aoi_a', 1);
    const st = availableQuestStages(s, c).find((x) => x.questId === 'q_garage')!;
    expect(pathCommand(st, true)).toBe('先へ進む：老人の家へ向かう');
    expect(pathCommand(st, false)).toBe('活路へ向かう：老人の家へ向かう');
    expect(pathCommand({ ...st, sub: true }, true)).toMatch(/^［寄り道］先へ進む：/);
    expect(pathCommand({ ...st, sub: true }, false)).toMatch(/^寄り道へ向かう：/);
    expect(pathsLabel(s, c, [st], 'x')).toBe('行き先 1つ・x');
    expect(pathsLabel(s, c, [], 'x')).toBe('まだ活路は見えない');
    expect(pathsLabel({ ...s, parts: c.parts.map((p) => p.id) }, c, [], 'x')).toBe('部品はそろった');
  });

  it('記録の表でも、見つけていない活路は、場所の名前と手帳の文だけ', () => {
    const { quests } = recordMore(fresh(), c);
    for (const [i, q] of fresh().quests.entries()) expect(quests[i]).toMatchObject({ label: `？　${areaName(c, byId(c.quests, q.questId).area)}`, value: `${noteLine(byId(c.quests, q.questId).note)}見つけられなかった` });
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
