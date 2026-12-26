import { describe, expect, it } from 'vitest';
import { startCombat } from '../../src/core/combat';
import { CONTENT } from '../../src/core/content';
import { newRun, step } from '../../src/core/engine';
import { Rng } from '../../src/core/rng';
import { currentSpeech, mutterLine, speechLine } from '../../src/core/speech';
import type { EnemyState, RunState } from '../../src/core/types';
import { voiceParts, voiceShakes } from '../../src/ui/combatLog';

function fight(id: string, seed = 7): { s: RunState; e: EnemyState } {
  const s = newRun(CONTENT, 'aoi', 'aoi_a', seed);
  startCombat({ s, c: CONTENT, rng: new Rng(seed), changes: [] }, { enemies: [id], start: 'normal' });
  s.phase = 'combat';
  const e = s.combat?.enemies[0];
  if (!e) throw new Error('敵がいない');
  e.intent = 'echo';
  return { s, e };
}
const speech = (id: string) => {
  const sp = CONTENT.enemies.find((x) => x.id === id)?.echo?.speech;
  if (!sp) throw new Error(id);
  return sp;
};
const kind = (s: RunState, e: EnemyState): string => currentSpeech(s, CONTENT, e).kind;

describe('エコーズの台詞', () => {
  it('状況に合わせて種類が変わる', () => {
    const { s, e } = fight('EN01');
    const cs = s.combat;
    if (!cs) throw new Error();
    expect(kind(s, e)).toBe('meet');
    cs.round = 2;
    expect(kind(s, e)).toBe('murmur');
    e.hp = 3;
    expect(kind(s, e)).toBe('murmur');
    e.intent = 'bite';
    expect(kind(s, e)).toBe('rage');
    e.hp = 20;
    expect(kind(s, e)).toBe('murmur');
    e.rage = 2;
    expect(kind(s, e)).toBe('rage');
    e.calm = true;
    e.stun = 1;
    expect(currentSpeech(s, CONTENT, e)).toEqual({ kind: 'right', text: '……ただいま' });
  });

  it('続くラウンドで同じ台詞を選ばない。つぶやきは敵の欄と重ならない', () => {
    const { s, e } = fight('EN02');
    const cs = s.combat;
    if (!cs) throw new Error();
    let prev = '';
    for (let r = 2; r < 12; r++) {
      cs.round = r;
      const now = currentSpeech(s, CONTENT, e).text;
      expect(now).not.toBe(prev);
      for (let i = 0; i < 3; i++) expect(mutterLine(s, CONTENT, e, i)).not.toBe(now);
      prev = now;
    }
  });

  it('呼ぶ者は、操作キャラの名前を呼ぶ', () => {
    const { s, e } = fight('EN15_GEN');
    expect(s.combat?.roundLog.join('\n')).toContain('「…葵……コッチダァ……コノ路地ィ……」');
    e.calm = true;
    e.stun = 1;
    expect(currentSpeech(s, CONTENT, e).text).toBe('……葵か。達者でな');
    // 応えそこねの台詞がない種類は、激昂の台詞を使う
    expect(speech('EN15_GEN').rage).toContain(speechLine(s, CONTENT, e, 'wrong'));
  });

  it('応え方で、倒れるときの言葉が変わる', () => {
    const run = (sequence: (e: EnemyState) => number[]) => {
      const { s, e } = fight('EN01');
      e.answer = [0, 1];
      e.hp = 1;
      const st = step(s, { type: 'combatExecute', actions: [{ action: 'answer', target: e.uid, sequence: sequence(e) }] }, CONTENT);
      return st;
    };
    const ok = run((e) => e.answer);
    const okE = ok.combat?.enemies[0];
    expect(okE?.calm).toBe(true);
    expect(ok.combat?.roundLog.join('\n')).toContain('「……ただいま」');
    const ng = run(() => [4, 4]);
    expect(ng.combat?.enemies[0]?.calm).toBe(false);
    expect(ng.combat?.roundLog.join('\n')).toContain(`「${speech('EN01').wrong?.[0]}」`);
  });

  it('どの感染者も、声をのばして、とぎれさせる（人の言葉に戻るときだけ、のばさない）', () => {
    for (const e of CONTENT.enemies)
      for (const [k, lines] of Object.entries(e.echo?.speech ?? {}))
        for (const l of lines) {
          const stretched = /[ァィゥェォ゛]|ンン/.test(l);
          if (k === 'right') expect(stretched, l).toBe(false);
          // 激昂は、同じ言葉のくり返しでもよい
          else if (k !== 'rage') expect(stretched, `${e.id} ${k}：${l}`).toBe(true);
        }
  });

  it('描写に同じ言葉が入っているときは、くり返さない', () => {
    const { s, e } = fight('EN06');
    const st = step(s, { type: 'combatExecute', actions: [{ action: 'answer', target: e.uid, sequence: e.answer }] }, CONTENT);
    expect(st.combat?.roundLog.join('\n').match(/……ご苦労さまです/g)?.length).toBe(1);
  });
});

describe('台詞の見せ方', () => {
  it('激昂したときだけ、最後の叫びを差し色にする。つなげると元に戻る', () => {
    expect(voiceParts('フミコ！！ フミコ！！ フ■コ！！', true).map((p) => [p.text, p.hot])).toEqual([['フミコ！！ フミコ！！', false], [' フ■コ！！', true]]);
    expect(voiceParts('開ケテ開ケテ', true)).toEqual([{ text: '開ケテ開ケテ', hot: true }]);
    expect(voiceParts('助ケテ！！ 助ケテ！！', false)).toEqual([{ text: '助ケテ！！ 助ケテ！！', hot: false }]);
    for (const e of CONTENT.enemies) for (const l of e.echo?.speech.rage ?? []) expect(voiceParts(l, true).map((p) => p.text).join('')).toBe(l);
  });
  it('揺れるのは、激昂した相手の叫びだけ', () => {
    expect(voiceShakes('居ルンダロ！！', true)).toBe(true);
    expect(voiceShakes('開ケテ開ケテ', true)).toBe(false);
    expect(voiceShakes('助ケテ！！', false)).toBe(false);
  });
});
