import { describe, expect, it } from 'vitest';
import { INK, lineTones, RED, rgb } from '../../src/ui/art/ink';
import { blockTones, redNeeded } from '../../src/ui/art/sceneArt';

const lum = (hex: string): number => {
  const [r, g, b] = rgb(hex).map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string): number => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);

describe('緑の4段階', () => {
  it('明るい順に並び、紙の上の文字は読める濃さがある', () => {
    const order = [INK.paper, INK.light, INK.shade, INK.ink].map(lum);
    expect([...order].sort((a, b) => b - a)).toEqual(order);
    for (const c of [INK.ink, INK.shade, INK.accent]) expect(contrast(INK.paper, c), c).toBeGreaterThanOrEqual(4.5);
  });

  it('線画：まっすぐな境目はくっきり残り、細かい点の集まりは中間の緑になる', () => {
    const w = 8;
    const edge = lineTones(new Uint8Array(w * 8).map((_, i) => (i % w < 4 ? 0 : 1)), w, 8);
    expect([...edge.slice(3 * w, 4 * w)]).toEqual([0, 0, 0, 0, 3, 3, 3, 3]);
    const dots = lineTones(new Uint8Array(w * 8).map((_, i) => ((i % w) + Math.floor(i / w)) % 2), w, 8);
    expect(new Set(dots.slice(3 * w + 2, 3 * w + 6))).toEqual(new Set([1, 2]));
  });

  it('線画：赤は赤の番号になり、透明のとなりは白黒に影響しない', () => {
    expect(lineTones(new Uint8Array([2]), 1, 1)[0]).toBe(RED);
    expect([...lineTones(new Uint8Array([3, 0, 3]), 3, 1)][1]).toBe(0);
    expect([...lineTones(new Uint8Array([3, 1, 3]), 3, 1)][1]).toBe(3);
  });

  it('場面：2×2マスの白の割合で段階が決まる', () => {
    const one = (v: number[]): number | undefined => blockTones(new Uint8Array(v), new Uint8Array(v), 2, 2)[0];
    expect(one([0, 0, 0, 0])).toBe(0);
    expect(one([0, 0, 0, 1])).toBe(1);
    expect(one([0, 1, 1, 0])).toBe(1);
    expect(one([1, 1, 1, 0])).toBe(2);
    expect(one([1, 1, 1, 1])).toBe(3);
    expect(one([2, 2, 1, 0])).toBe(RED);
  });

  it('物語の挿絵だけは、赤い点が1つでも赤のまま残る（感染者の小さな目）', () => {
    const one = new Uint8Array([2, 1, 0, 0]);
    expect(blockTones(one, one, 2, 2, redNeeded('ev_school_yard_near'))[0]).toBe(RED);
    expect(blockTones(one, one, 2, 2, redNeeded('school'))[0]).not.toBe(RED);
  });

  it('場面：暗さの網点は、線と見分けられる濃い緑になる', () => {
    expect(blockTones(new Uint8Array([1, 1, 1, 1]), new Uint8Array([0, 0, 0, 0]), 2, 2)[0]).toBe(2);
  });
});
