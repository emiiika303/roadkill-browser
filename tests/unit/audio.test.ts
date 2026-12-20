import { describe, expect, it } from 'vitest';
import { CONTENT } from '../../src/core/content';
import { newRun } from '../../src/core/engine';
import type { CombatState, RunState } from '../../src/core/types';
import { chooseSong } from '../../src/ui/audio/choose';
import { clampLevel } from '../../src/ui/audio/output';
import { readSettings, type Settings } from '../../src/ui/settings';

const c = CONTENT;
const ch = c.characters[0]!;
const base = (): RunState => newRun(c, ch.id, ch.traitSets[0]!.id, 7);
const DAY = 12 * 60;
const NIGHT = 22 * 60;
const area = c.locations.find((l) => l.kind === 'area')!.id;
const home = c.locations.find((l) => l.kind === 'base')!.id;

describe('場面の曲', () => {
  it('はじまりはタイトルの曲', () => {
    expect(chooseSong(base(), c)).toBe('title');
  });

  it('拠点：昼は「仮の灯り」、夜は「雨の夜」', () => {
    const s = base();
    s.phase = 'hub';
    s.locationId = home;
    s.clock = DAY;
    expect(chooseSong(s, c)).toBe('base');
    s.clock = NIGHT;
    expect(chooseSong(s, c)).toBe('baseNight');
  });

  it('探索：昼は「空っぽの街」、夜は無音', () => {
    const s = base();
    s.phase = 'area';
    s.locationId = area;
    s.clock = DAY;
    expect(chooseSong(s, c)).toBe('explore');
    s.clock = NIGHT;
    expect(chooseSong(s, c)).toBeNull();
    s.phase = 'event';
    expect(chooseSong(s, c)).toBeNull();
  });

  it('戦闘：ふつうは「走ってくる」、主は「主」。夜でも鳴る', () => {
    const s = base();
    s.phase = 'combat';
    s.locationId = area;
    s.clock = NIGHT;
    s.combat = { bossFight: false } as CombatState;
    expect(chooseSong(s, c)).toBe('combat');
    s.combat = { bossFight: true } as CombatState;
    expect(chooseSong(s, c)).toBe('boss');
  });

  it('脱出ルートの最後の危機は、その中の戦闘も「北へ」', () => {
    const s = base();
    const route = c.escapeRoutes[0]!;
    s.phase = 'event';
    s.event = { eventId: route.eventId, nodeId: 'start', hidden: {}, revealed: [], result: null, next: null, resolvedChoices: [] };
    expect(chooseSong(s, c)).toBe('crisis');
    s.phase = 'combat';
    s.combat = { bossFight: true } as CombatState;
    expect(chooseSong(s, c)).toBe('crisis');
  });

  it('脱出できたら「灰見を出る」、敗北は「ここで終わる」', () => {
    const s = base();
    s.outcome = { kind: 'clear', endingId: 'ED01' };
    expect(chooseSong(s, c)).toBe('escape');
    s.outcome = { kind: 'defeat', endingId: 'ED00' };
    expect(chooseSong(s, c)).toBe('gameover');
  });
});

describe('音量の設定', () => {
  const init: Settings = { bgm: 3, sfx: 3, fx: 'full', fastText: false };

  it('前の版の「おと：オフ」は0、「オン」は3として読む', () => {
    expect(readSettings({ muted: true, fx: 'weak' }, init)).toMatchObject({ bgm: 0, sfx: 0, fx: 'weak' });
    expect(readSettings({ muted: false, fastText: true }, init)).toMatchObject({ bgm: 3, sfx: 3, fastText: true });
  });

  it('新しい設定はそのまま読み、範囲の外は0〜5に収める', () => {
    expect(readSettings({ bgm: 5, sfx: 1 }, init)).toMatchObject({ bgm: 5, sfx: 1 });
    expect(readSettings({ bgm: 9, sfx: -2 }, init)).toMatchObject({ bgm: 5, sfx: 0 });
    expect(readSettings({ bgm: 'x', fx: 'zzz' }, init)).toMatchObject({ bgm: 3, fx: 'full' });
    expect(readSettings(null, init)).toEqual(init);
    expect(clampLevel(2.6, 0)).toBe(3);
  });
});
