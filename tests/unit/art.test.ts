import { describe, expect, it } from 'vitest';
import { CONTENT as c } from '../../src/core/content';
import { SCENE_IDS } from '../../src/ui/art/scenes';
import { SCENE_STANDIN } from '../../src/ui/art/standin';

describe('場面の絵', () => {
  it('データで使っている場面には、すべて絵がある（「*」は今いる場所の絵）', () => {
    const used = new Set<string>([...c.locations.map((l) => l.sceneId), ...c.events.map((e) => e.sceneId)]);
    used.delete('*');
    for (const id of used) expect(SCENE_IDS, id).toContain(SCENE_STANDIN[id] ?? id);
  });
});
