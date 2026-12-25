import { describe, expect, it } from 'vitest';
import { CONTENT } from '../../src/core/content';
import { FACE_IDS, faceMap, scale2x } from '../../src/ui/art/ink';
import { codeSprite, SPRITE_H, SPRITE_W, SPRITES } from '../../src/ui/art/sprites';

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
    for (const e of CONTENT.enemies) expect(codeSprite(e.spriteId), e.id).toBeDefined();
  });

  it('顔の絵は24×24で、操作できるキャラ全員にある', () => {
    for (const id of FACE_IDS) {
      const m = faceMap(id)!;
      expect(m.length, id).toBe(24);
      for (const row of m) expect(row.length, `${id}: ${row}`).toBe(24);
      expect(scale2x(m).length).toBe(48);
    }
    for (const ch of CONTENT.characters.filter((x) => x.available)) expect(FACE_IDS).toContain(ch.id);
  });
});
