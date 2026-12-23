import { describe, expect, it } from 'vitest';
import { clampLevel } from '../../src/ui/audio/output';
import { readSettings, type Settings } from '../../src/ui/settings';


describe('音量の設定', () => {
  const init: Settings = { bgm: 3, sfx: 3, fx: 'full', jump: 'full', shake: true, blink: true, fastText: false, dice: true };

  it('前の版の「おと：オフ」は0、「オン」は3として読む', () => {
    expect(readSettings({ muted: true, fx: 'weak' }, init)).toMatchObject({ bgm: 0, sfx: 0, fx: 'weak' });
    expect(readSettings({ muted: false, fastText: true }, init)).toMatchObject({ bgm: 3, sfx: 3, fastText: true });
  });

  it('新しい設定はそのまま読み、範囲の外は0〜5に収める', () => {
    expect(readSettings({ bgm: 5, sfx: 1 }, init)).toMatchObject({ bgm: 5, sfx: 1 });
    expect(readSettings({ bgm: 9, sfx: -2 }, init)).toMatchObject({ bgm: 5, sfx: 0 });
    expect(readSettings({ bgm: 'x', fx: 'zzz' }, init)).toMatchObject({ bgm: 3, fx: 'full' });
    expect(readSettings(null, init)).toEqual(init);
    expect(readSettings({ jump: 'off', shake: false, blink: 'x' }, init)).toMatchObject({ jump: 'off', shake: false, blink: true });
    expect(clampLevel(2.6, 0)).toBe(3);
  });
});
