import { describe, expect, it } from 'vitest';
import { CONTENT } from '../../src/core/content';
import { simulate } from '../../src/devtools/sim';
import { validate } from '../../scripts/validate-data.mjs';

describe('データ検証（T13・T19）', () => {
  it('data/ にエラーがない', () => {
    const root = new URL('../../data/', import.meta.url).pathname;
    const { errors } = validate(root) as { errors: string[] };
    expect(errors).toEqual([]);
  });
});

describe('自動周回シミュレーション（GDD 20.2）', () => {
  const chars = CONTENT.characters.filter((ch) => ch.available).flatMap((ch) => ch.traitSets.map((t) => [ch.id, t.id] as const));

  it('ランダム方針で全キャラを回しても、エラー・進行不能がない', () => {
    for (let seed = 1; seed <= 96; seed++) {
      const [ch, set] = chars[seed % chars.length]!;
      const r = simulate(CONTENT, seed, 'random', ch, set, 6000);
      expect(r.outcome, `${set} seed ${seed}: ${r.error ?? ''}`).not.toBe('error');
      expect(r.outcome, `${set} seed ${seed}`).not.toBe('stuck');
    }
  });

  it('クエスト方針では、全キャラが最後まで遊べて、どのキャラも脱出できることがある', () => {
    const clears: Record<string, number> = {};
    for (let seed = 1; seed <= 160; seed++) {
      const [ch, set] = chars[seed % chars.length]!;
      const r = simulate(CONTENT, seed * 7919, 'questSub', ch, set, 8000);
      expect(r.outcome, `${set} seed ${seed}: ${r.error ?? ''}`).not.toBe('error');
      expect(r.outcome, `${set} seed ${seed}`).not.toBe('stuck');
      expect(r.outcome, `${set} seed ${seed}`).not.toBe('timeout');
      if (r.outcome === 'clear') clears[ch] = (clears[ch] ?? 0) + 1;
    }
    // 必敗のキャラがいない（GDD 20.2）
    for (const ch of CONTENT.characters.filter((x) => x.available)) expect(clears[ch.id] ?? 0, ch.id).toBeGreaterThan(0);
  }, 120000);
});
