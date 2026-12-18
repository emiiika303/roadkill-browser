/**
 * 保存・復元できる乱数生成器（mulberry32）。
 * ゲームロジックでは Math.random を使わず、必ずこれを使う（GDD 15.3）。
 * 同じシードからは必ず同じ数列が出る。
 */
export interface RngState {
  readonly algorithm: 'mulberry32';
  readonly state: number;
}

export const RNG_VERSION = 1;

export class Rng {
  private s: number;

  constructor(seed: number) {
    this.s = seed >>> 0;
  }

  static fromState(saved: RngState): Rng {
    const rng = new Rng(0);
    rng.s = saved.state >>> 0;
    return rng;
  }

  toState(): RngState {
    return { algorithm: 'mulberry32', state: this.s };
  }

  /** 0以上1未満の数 */
  next(): number {
    this.s = (this.s + 0x6d2b79f5) >>> 0;
    let t = this.s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** min以上max以下の整数 */
  int(min: number, max: number): number {
    return min + Math.floor(this.next() * (max - min + 1));
  }

  /** 2d6 の合計 */
  roll2d6(): number {
    return this.int(1, 6) + this.int(1, 6);
  }

  /** 重み付き抽選。重みの合計が0以下なら undefined */
  weighted<T>(items: readonly { value: T; weight: number }[]): T | undefined {
    const total = items.reduce((sum, i) => sum + Math.max(0, i.weight), 0);
    if (total <= 0) return undefined;
    let r = this.next() * total;
    for (const item of items) {
      r -= Math.max(0, item.weight);
      if (r < 0) return item.value;
    }
    return items[items.length - 1]?.value;
  }

  /** 新しい配列としてシャッフル（Fisher–Yates） */
  shuffle<T>(items: readonly T[]): T[] {
    const out = items.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = this.int(0, i);
      const a = out[i] as T;
      out[i] = out[j] as T;
      out[j] = a;
    }
    return out;
  }
}
