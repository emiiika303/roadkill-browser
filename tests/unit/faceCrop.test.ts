import { describe, expect, it } from 'vitest';
import { CONTENT } from '../../src/core/content';
import { FACE_CROP } from '../../src/ui/art/faceCrop';

const BUSTS = Object.keys(import.meta.glob('../../assets/busts/*.png'));

describe('顔のアップ（上の欄・人物画面）', () => {
  it('操作キャラと仲間の全員に、胸から上の絵と切り出す場所があり、絵（256×288）からはみ出さない', () => {
    for (const { id } of [...CONTENT.characters, ...CONTENT.companions]) {
      expect(BUSTS.some((f) => f.endsWith(`/bust_${id}.png`)), id).toBe(true);
      const at = FACE_CROP[id] ?? { x: 999, y: 999, size: 0 };
      expect(at.x + at.size, id).toBeLessThanOrEqual(256);
      expect(at.y + at.size, id).toBeLessThanOrEqual(288);
    }
  });
});
