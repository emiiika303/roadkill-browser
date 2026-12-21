import { describe, expect, it } from 'vitest';
import { CONTENT } from '../../src/core/content';
import { newRun } from '../../src/core/engine';
import { maxHp } from '../../src/core/rules';
import type { CombatState, RunState } from '../../src/core/types';
import { BGM } from '../../src/sound/data/bgm';
import { chooseMusic } from '../../src/ui/audio/choose';

const c = CONTENT;
const ch = c.characters[0]!;
const DAY = 12 * 60;
const NIGHT = 22 * 60;
function run(over: Partial<RunState> = {}): RunState {
  const s = newRun(c, ch.id, ch.traitSets[0]!.id, 11);
  s.phase = 'hub';
  s.locationId = 'residential';
  s.clock = DAY;
  s.despair = 0;
  return Object.assign(s, over);
}
const combat = (over: Partial<CombatState> = {}): CombatState => ({ enemies: [], reinforcements: 0, bossFight: false, ...over }) as CombatState;
const song = (s: RunState, scene = 'residential'): string | null => chooseMusic(s, c, scene).id;

describe('場面の曲（新しい音源・割り当て案のとおり）', () => {
  it('プロローグはタイトル曲、結末は勝てばエンディング・負ければゲームオーバー', () => {
    expect(song(run({ phase: 'prologue' }))).toBe('title');
    expect(song(run({ outcome: { kind: 'clear', endingId: 'ED01' } }))).toBe('ending');
    expect(song(run({ outcome: { kind: 'defeat', endingId: 'ED02' } }))).toBe('gameover');
  });

  it('戦闘・主との戦い・拠点の襲撃で曲が分かれる', () => {
    expect(song(run({ phase: 'combat', combat: combat() }))).toBe('battle');
    expect(song(run({ phase: 'combat', combat: combat({ bossFight: true }) }))).toBe('boss');
    expect(song(run({ phase: 'combat', combat: combat({ raid: true }) }))).toBe('dangerous');
  });

  it('脱出ルートの最後の危機は、その中の戦闘も同じ曲', () => {
    const ev = { eventId: c.escapeRoutes[0]!.eventId } as RunState['event'];
    expect(song(run({ event: ev }))).toBe('escape');
    expect(song(run({ event: ev, phase: 'combat', combat: combat() }))).toBe('escape');
  });

  it('拠点は昼も夜も「終わりの灯」で、夜は音を減らす', () => {
    const day = chooseMusic(run({ locationId: 'base' }), c, 'safehouse');
    const night = chooseMusic(run({ locationId: 'base', clock: NIGHT }), c, 'safehouse');
    expect([day.id, day.night]).toEqual(['safehouse', false]);
    expect([night.id, night.night]).toEqual(['safehouse', true]);
  });

  it('探索：昼の屋外・屋内、夜、絶望値75以上', () => {
    expect(song(run(), 'residential')).toBe('exploration');
    expect(song(run(), 'corridor')).toBe('indoor');
    expect(song(run({ clock: NIGHT }), 'residential')).toBe('night');
    expect(song(run({ despair: 75 }), 'residential')).toBe('despair');
    expect(song(run({ despair: 74 }), 'residential')).toBe('exploration');
  });

  it('体力3割以下で心音、戦闘ならテンポを上げる。絶望値は0.1きざみで曲へ', () => {
    const s = run();
    s.player.hp = Math.floor(maxHp(s, c) * 0.3);
    expect(chooseMusic(s, c, 'residential')).toMatchObject({ heartbeat: 72, tempo: 1 });
    s.phase = 'combat';
    s.combat = combat();
    expect(chooseMusic(s, c, 'residential')).toMatchObject({ heartbeat: 72, tempo: 1.1 });
    expect(chooseMusic(run(), c, 'residential')).toMatchObject({ heartbeat: 0, tempo: 1, despair: 0 });
    expect(chooseMusic(run({ despair: 55 }), c, 'residential').despair).toBe(0.6);
    expect(chooseMusic(run({ phase: 'prologue', despair: 55 }), c, 'residential').despair).toBe(0);
  });

  it('選ぶ曲はどれも新しい音源にある', () => {
    for (const id of ['title', 'ending', 'gameover', 'battle', 'boss', 'dangerous', 'escape', 'safehouse', 'exploration', 'indoor', 'night', 'despair']) {
      expect(BGM[id]).toBeDefined();
    }
    expect(BGM['safehouse']?.night).toEqual(['p2']);
  });
});
