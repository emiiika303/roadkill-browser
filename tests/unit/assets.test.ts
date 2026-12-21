import { describe, expect, it } from 'vitest';
import { CONTENT as c } from '../../src/core/content';

// 絵をdata URLとして読み込む（PNGの幅と高さを見るため）
const FACES = import.meta.glob<string>('../../assets/faces/*.png', { eager: true, query: '?inline', import: 'default' });
const ENEMIES = import.meta.glob<string>('../../assets/enemies/*.png', { eager: true, query: '?inline', import: 'default' });

/** PNGの幅と高さ（IHDRの中身） */
function pngSize(dataUrl: string): [number, number] {
  const bin = atob(dataUrl.slice(dataUrl.indexOf(',') + 1, dataUrl.indexOf(',') + 1 + 40));
  const u32 = (o: number): number => ((bin.charCodeAt(o) << 24) | (bin.charCodeAt(o + 1) << 16) | (bin.charCodeAt(o + 2) << 8) | bin.charCodeAt(o + 3)) >>> 0;
  return [u32(16), u32(20)];
}
const fileName = (path: string): string => path.split('/').pop() ?? '';

describe('用意された絵（assets/）', () => {
  it('顔の絵は、いる人物のidで、正方形で、48の整数倍', () => {
    const ids = new Set([...c.characters.map((x) => x.id), ...c.companions.map((x) => x.id), c.shop.id]);
    expect(Object.keys(FACES).length).toBeGreaterThan(0);
    for (const [path, url] of Object.entries(FACES)) {
      const f = fileName(path);
      const m = /^face_([a-z]+)\.png$/.exec(f);
      expect(m, f).not.toBeNull();
      expect(ids, f).toContain(m?.[1]);
      const [w, h] = pngSize(url);
      expect(w, f).toBe(h);
      expect(w % 48, f).toBe(0);
    }
  });

  it('敵の絵は、データにある絵のidで1枚ずつ、縦横の比が2:3', () => {
    const sprites = new Set(c.enemies.map((e) => e.spriteId));
    for (const [path, url] of Object.entries(ENEMIES)) {
      const f = fileName(path);
      const m = /^enemy_([a-z]+)\.png$/.exec(f);
      expect(m, f).not.toBeNull();
      expect(sprites, f).toContain(m?.[1]);
      const [w, h] = pngSize(url);
      expect(w * 3, f).toBe(h * 2);
    }
  });

  it('どの敵にも用意された絵がある', () => {
    const files = new Set(Object.keys(ENEMIES).map(fileName));
    for (const id of new Set(c.enemies.map((e) => e.spriteId))) expect(files, id).toContain(`enemy_${id}.png`);
  });
});

describe('アイテムの仮の絵', () => {
  it('どの種類のアイテムにも16×16の絵がある', async () => {
    const { itemIconMap, materialIconMap } = await import('../../src/ui/art/icons');
    for (const item of c.items) {
      const map = itemIconMap(item.id, item.category);
      expect(map.length, item.id).toBe(16);
      expect(map.every((r) => r.length === 16), item.id).toBe(true);
      expect(map.join('').includes('k'), item.id).toBe(true);
    }
    expect(materialIconMap().join('').includes('k')).toBe(true);
  });
});
