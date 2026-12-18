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
  const chars: [string, string][] = [
    ['aoi', 'aoi_a'],
    ['aoi', 'aoi_b'],
    ['miho', 'miho_a'],
    ['miho', 'miho_b'],
  ];

  it('ランダム方針で100ラン回しても、エラー・進行不能がない', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const [ch, set] = chars[seed % 4]!;
      const r = simulate(CONTENT, seed, 'random', ch, set, 4000);
      expect(r.outcome, `seed ${seed}: ${r.error ?? ''}`).not.toBe('error');
      expect(r.outcome, `seed ${seed}`).not.toBe('stuck');
    }
  });

  it('クエスト方針では、ほとんどのランで最後まで遊べる', () => {
    let clears = 0;
    for (let seed = 1; seed <= 100; seed++) {
      const [ch, set] = chars[seed % 4]!;
      const r = simulate(CONTENT, seed, seed % 2 ? 'quest' : 'questSub', ch, set);
      expect(r.outcome, `seed ${seed}: ${r.error ?? ''}`).not.toBe('error');
      expect(r.outcome).not.toBe('stuck');
      expect(r.outcome).not.toBe('timeout');
      if (r.outcome === 'clear') clears++;
    }
    expect(clears).toBeGreaterThan(30);
  });
});
