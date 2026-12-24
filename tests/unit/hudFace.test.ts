import { describe, expect, it } from 'vitest';
import { CONTENT } from '../../src/core/content';
import { HUD_FACE_AT, HUD_FACE_SRC } from '../../src/ui/art/hudFace';

const BUSTS = Object.keys(import.meta.glob('../../assets/busts/*.png'));

describe('上の欄の、顔のアップ', () => {
  it('操作キャラ全員に、胸から上の絵と切り出す場所があり、絵（256×288）からはみ出さない', () => {
    for (const ch of CONTENT.characters) {
      expect(BUSTS.some((f) => f.endsWith(`/bust_${ch.id}.png`)), ch.id).toBe(true);
      const at = HUD_FACE_AT[ch.id];
      expect(at, ch.id).toBeDefined();
      expect((at?.x ?? 999) + HUD_FACE_SRC, ch.id).toBeLessThanOrEqual(256);
      expect((at?.y ?? 999) + HUD_FACE_SRC, ch.id).toBeLessThanOrEqual(288);
    }
  });
});
