import { describe, expect, it } from 'vitest';
import { CONTENT as c } from '../../src/core/content';
import { startEvent, step, vehicleDef } from '../../src/core/engine';
import { Rng } from '../../src/core/rng';
import { chancePercent, type Ctx, judgeRoll } from '../../src/core/rules';
import { CONTENT_VERSION } from '../../src/core/version';
import { parseSave, wrapRun } from '../../src/core/save';
import type { RunState } from '../../src/core/types';
import { faceResults, needText, RESULT_LABEL, sumText } from '../../src/ui/dice';
import { foundRun } from './fixtures';

const ctxOf = (s: RunState): Ctx => ({ s, c, rng: Rng.fromState(s.rng), changes: [] });
const run = (seed: number): RunState => step(foundRun(c, 'aoi', c.characters.find((x) => x.id === 'aoi')!.traitSets[0]!.id, seed), { type: 'begin' }, c);

describe('サイコロのウィンドウの文字', () => {
  it('必要な目の数は、選択肢に出ている成功率と必ず合う', () => {
    for (let mod = -10; mod <= 20; mod++)
      for (const target of [11, 13, 14, 17]) {
        const ok = faceResults(mod, target).filter((x) => x === 'success').length;
        expect(ok * 10).toBe(chancePercent(mod, target));
      }
  });

  it('必要な目を言葉にする', () => {
    expect(needText(5, 11)).toBe('6以上で成功');
    expect(needText(1, 11)).toBe('10だけで成功');
    // 能力がどれだけ高くても、1は失敗
    expect(needText(20, 11)).toBe('2以上で成功');
    expect(needText(-1, 11)).toBe('10だけで、かろうじて成功');
    expect(needText(0, 11)).toBe('9以上で、かろうじて成功');
    expect(needText(-5, 11)).toBe('成功する目はない');
  });

  it('足し算を見せる。1の目は、足し算ではなく必ず失敗と書く', () => {
    expect(sumText(7, 5, 11)).toBe('7 ＋ 5 ＝ 12（目標 11）');
    expect(sumText(7, -2, 11)).toBe('7 − 2 ＝ 5（目標 11）');
    expect(sumText(1, 20, 11)).toBe('1の目は、必ず失敗');
  });
});

describe('振ったサイコロの記録（画面で見せるため）', () => {
  /** 判定のある選択肢を、いろいろなイベントとシードで選んでみる */
  const checks = c.events.flatMap((ev) => Object.entries(ev.nodes).flatMap(([nodeId, n]) => n.choices.filter((x) => x.kind === 'check' && x.check).map((ch) => ({ ev, nodeId, ch }))));

  it('イベントの判定：出目と結果が、結果の文章と合う', () => {
    let seen = 0;
    for (const [i, { ev, nodeId, ch }] of checks.entries()) {
      const s = run(i + 1);
      const ctx = ctxOf(s);
      startEvent(ctx, ev);
      s.rng = ctx.rng.toState();
      s.phase = 'event';
      if (!s.event) continue;
      s.event.nodeId = nodeId;
      let t: RunState;
      try {
        t = step(s, { type: 'choose', choiceId: ch.id }, c);
      } catch {
        continue; // この状況では出ない選択肢
      }
      const r = t.lastRoll!;
      expect(r.stat).toBe(ch.check!.stat);
      expect(r.dice).toHaveLength(1);
      const d = r.dice[0]!;
      expect(d.result).toBe(judgeRoll(d.roll, r.mod, r.target));
      if (t.event?.result) {
        expect(t.event.result.text).toContain(`の判定：${RESULT_LABEL[d.result]}］`);
        // 次の操作で消える（前のサイコロをもう一度見せない）
        expect(step(t, { type: 'continue' }, c).lastRoll).toBeUndefined();
      }
      seen++;
    }
    expect(seen).toBeGreaterThan(50);
  });

  it('車の修理でも記録する。記録つきの状態も保存して読み込める', () => {
    const s = step(run(3), { type: 'ackNotice' }, c);
    s.parts = c.parts.map((p) => p.id);
    const t = step(s, { type: 'repair' }, c);
    expect(t.lastRoll).toMatchObject({ stat: 'INT', target: vehicleDef(s, c).repairTarget });
    expect(t.vehicle.repaired).toBe(t.lastRoll!.dice[0]!.result !== 'failure');
    expect(t.contentVersion).toBe(CONTENT_VERSION);
    const back = parseSave(JSON.parse(JSON.stringify(wrapRun(t))), c);
    expect(back.ok).toBe(true);
  });
});
