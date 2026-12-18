import { describe, expect, it } from 'vitest';
import { Rng } from '../../src/core/rng';

describe('Rng', () => {
  it('同じシードからは同じ数列が出る', () => {
    const a = new Rng(12345);
    const b = new Rng(12345);
    const seqA = Array.from({ length: 20 }, () => a.next());
    const seqB = Array.from({ length: 20 }, () => b.next());
    expect(seqA).toEqual(seqB);
  });

  it('保存した状態から再開すると続きの数列が一致する', () => {
    const a = new Rng(42);
    for (let i = 0; i < 7; i++) a.next();
    const saved = a.toState();
    const expected = Array.from({ length: 10 }, () => a.next());
    const b = Rng.fromState(saved);
    expect(Array.from({ length: 10 }, () => b.next())).toEqual(expected);
  });

  it('2d6 は2〜12の範囲に収まる', () => {
    const rng = new Rng(7);
    for (let i = 0; i < 1000; i++) {
      const v = rng.roll2d6();
      expect(v).toBeGreaterThanOrEqual(2);
      expect(v).toBeLessThanOrEqual(12);
    }
  });

  it('重みが0の候補は選ばれない', () => {
    const rng = new Rng(99);
    for (let i = 0; i < 500; i++) {
      const v = rng.weighted([
        { value: 'a', weight: 0 },
        { value: 'b', weight: 3 },
      ]);
      expect(v).toBe('b');
    }
  });

  it('シャッフルは要素を失わない', () => {
    const rng = new Rng(1);
    const src = [1, 2, 3, 4, 5, 6, 7, 8];
    expect(rng.shuffle(src).sort()).toEqual(src);
  });
});
