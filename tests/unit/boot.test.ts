import { describe, expect, it } from 'vitest';
import { BOOT, BOOT_W, bootEnd, bootFrame, FIGURE, GLYPHS, LOGO, LOGO_SAG, LOGO_Y, ODD_IN, pickOddity, TEXT_EDITION, TEXT_ODD, TEXT_YEAR, textWidth } from '../../src/ui/bootTimeline';

const full = { quiet: false, blink: true, oddity: 'figure' } as const;

describe('起動画面の流れ', () => {
  it('ロゴは下へだけ動き、途中で引っかかり、まん中で止まる', () => {
    const ys: number[] = [];
    for (let t = 0; t < BOOT.fade; t += 10) {
      const y = bootFrame(t, full).logoY;
      if (y !== null) ys.push(y);
    }
    expect([...ys].sort((a, b) => a - b)).toEqual(ys);
    expect(ys.at(-1)).toBe(LOGO_Y);
    expect(bootFrame(BOOT.hitch, full).logoY).toBe(bootFrame(BOOT.hitchEnd - 1, full).logoY);
    expect(bootFrame(BOOT.hitch - 1, full).sag).toBe(0);
    expect(bootFrame(BOOT.land, full).sag).toBe(LOGO_SAG);
  });

  it('縦長の画面でも、ロゴは画面のいちばん上の外から降りてくる', () => {
    for (const margin of [0, 90]) expect(bootFrame(BOOT.lit, { ...full, margin }).logoY).toBeLessThanOrEqual(-margin - LOGO.length);
  });

  it('約3.5秒で終わる。年と版の字は、ロゴが止まってから順に出る', () => {
    expect(bootEnd(false)).toBe(3500);
    expect(bootFrame(BOOT.land, full)).toMatchObject({ year: false, edition: false });
    expect(bootFrame(BOOT.year, full)).toMatchObject({ year: true, edition: false });
    expect(bootFrame(BOOT.edition, full)).toMatchObject({ year: true, edition: true });
  });

  it('異常は一瞬だけで、消えたあとはふつうの画面に戻る', () => {
    expect(BOOT.oddEnd - BOOT.odd).toBeLessThanOrEqual(200);
    expect(bootFrame(BOOT.odd - 1, full).oddity).toBe(null);
    expect(bootFrame(BOOT.odd, full).oddity).toBe('figure');
    expect(bootFrame(BOOT.oddEnd, full)).toMatchObject({ oddity: null, edition: true });
  });

  it('静かな版は、動き・ちらつき・ずれがない', () => {
    const quiet = { quiet: true, blink: true, oddity: null } as const;
    const seen = new Set<string>();
    for (let t = 0; t < bootEnd(true); t += 10) {
      const f = bootFrame(t, quiet);
      expect(f).toMatchObject({ tone: 0, band: null, sag: 0, oddity: null });
      seen.add(String(f.logoY));
    }
    expect([...seen]).toEqual(['null', String(LOGO_Y)]);
  });
});

describe('一瞬の異常', () => {
  it('たまにだけ起きる。同じシードなら同じ', () => {
    const n = 6000;
    const all = Array.from({ length: n }, (_, i) => pickOddity(i + 1, 'full', false));
    const rate = all.filter((x) => x !== null).length / n;
    expect(rate).toBeGreaterThan(0.7 / ODD_IN);
    expect(rate).toBeLessThan(1.3 / ODD_IN);
    expect(all).toContain('words');
    expect(all).toContain('figure');
    expect(pickOddity(77, 'full', false)).toBe(pickOddity(77, 'full', false));
  });

  it('驚かせる演出が「なし」か静かな版では起きず、「軽減」では人影が出ない', () => {
    for (let i = 1; i < 500; i++) {
      expect(pickOddity(i, 'off', false)).toBe(null);
      expect(pickOddity(i, 'full', true)).toBe(null);
      expect(pickOddity(i, 'weak', false)).not.toBe('figure');
    }
  });
});

describe('起動画面のドット絵', () => {
  it('ロゴと人影は四角くそろい、字はすべて5×7で用意され、画面の幅に収まる', () => {
    for (const map of [LOGO, FIGURE]) expect(new Set(map.map((r) => r.length)).size).toBe(1);
    for (const s of [TEXT_YEAR, TEXT_EDITION, TEXT_ODD]) {
      expect(textWidth(s)).toBeLessThan(BOOT_W - 8);
      for (const ch of s) {
        expect(GLYPHS[ch], ch).toHaveLength(7);
        for (const row of GLYPHS[ch] ?? []) expect(row).toHaveLength(5);
      }
    }
  });
});
