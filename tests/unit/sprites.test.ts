import { describe, expect, it } from 'vitest';
import { CONTENT } from '../../src/core/content';
import { SPRITE_H, SPRITE_W, SPRITES } from '../../src/ui/art/sprites';

describe('ドット絵（エコーズ）', () => {
  it('すべての絵が16×24で、使う色がすべて定義されている', () => {
    for (const [id, sp] of Object.entries(SPRITES)) {
      expect(sp.map.length, id).toBe(SPRITE_H);
      for (const row of sp.map) {
        expect(row.length, `${id}: ${row}`).toBe(SPRITE_W);
        for (const ch of row) if (ch !== '.') expect(sp.colors[ch], `${id}: 色 ${ch}`).toBeDefined();
      }
    }
  });

  it('すべての敵に絵がある', () => {
    for (const e of CONTENT.enemies) expect(SPRITES[e.spriteId], e.id).toBeDefined();
  });
});
