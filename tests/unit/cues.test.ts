import { describe, expect, it } from 'vitest';
import { CONTENT } from '../../src/core/content';
import { newRun } from '../../src/core/engine';
import type { CombatState, Command, EnemyState, RunState } from '../../src/core/types';
import { chooseRain } from '../../src/ui/audio/choose';
import { soundCues } from '../../src/ui/audio/cues';
import { renderRadio, renderRain } from '../../src/ui/audio/noise';

const c = CONTENT;
const ch = c.characters[0]!;
const run = (): RunState => newRun(c, ch.id, ch.traitSets[0]!.id, 11);
const clone = (s: RunState): RunState => structuredClone(s);
const NOOP: Command = { type: 'rest' };
const echo = c.enemies.find((e) => !e.human && !e.screamNoise)!;
const screamer = c.enemies.find((e) => (e.screamNoise ?? 0) > 0)!;

function enemy(id: string, uid: number, over: Partial<EnemyState> = {}): EnemyState {
  return { uid, enemyId: id, hp: 5, intent: 'bite', stun: 0, dead: false, ...over } as EnemyState;
}
function combat(enemies: EnemyState[], reinforcements = 0): CombatState {
  return { enemies, reinforcements, bossFight: false } as CombatState;
}

describe('効果音のきっかけ', () => {
  it('部品・レベルアップ・脱出・ラジオ', () => {
    const a = run();
    const b = clone(a);
    b.parts.push('battery');
    b.player.pendingLevelUps += 1;
    b.outcome = { kind: 'clear', endingId: 'ED01' };
    expect(soundCues(a, b, NOOP, c)).toEqual(['levelUp', 'part', 'escape']);
    expect(soundCues(a, clone(a), { type: 'baseAction', action: 'news' }, c)).toEqual(['radio']);
  });

  it('噛みつこうとしていた敵がいて体力が減れば「噛まれた」、いなければ「打たれた」', () => {
    const a = run();
    a.combat = combat([enemy(echo.id, 1)]);
    const b = clone(a);
    b.player.hp -= 2;
    expect(soundCues(a, b, NOOP, c)).toContain('bite');
    const quiet = run();
    const hurt = clone(quiet);
    hurt.player.hp -= 2;
    expect(soundCues(quiet, hurt, NOOP, c)).toEqual(['hit']);
  });

  it('火炎瓶・増援・叫び声', () => {
    const a = run();
    a.combat = combat([enemy(screamer.id, 1, { intent: 'grab' as EnemyState['intent'] })]);
    const b = clone(a);
    b.combat!.reinforcements = 1;
    const cmd: Command = { type: 'combatExecute', actions: [{ action: 'throw' }] };
    expect(soundCues(a, b, cmd, c)).toEqual(['molotov', 'scream', 'reinforce']);
    // 喉を打たれたら叫ばない
    b.combat!.enemies[0]!.silenced = true;
    expect(soundCues(a, b, cmd, c)).not.toContain('scream');
  });

  it('仲間が加わる・去る', () => {
    const id = c.companions[0]!.id;
    const a = run();
    const b = clone(a);
    b.companions.push({ id, status: 'with' } as RunState['companions'][number]);
    expect(soundCues(a, b, NOOP, c)).toEqual(['recruit']);
    const d = clone(b);
    d.companions[0]!.status = 'lost';
    expect(soundCues(b, d, NOOP, c)).toEqual(['companionLost']);
  });
});

describe('雨音', () => {
  it('長雨の回だけ、屋内では小さく、ランが終われば止める', () => {
    const s = run();
    s.calamityId = 'CA01';
    expect(chooseRain(s, 'residential')).toBe('outdoor');
    expect(chooseRain(s, 'safehouse')).toBe('indoor');
    s.calamityId = 'OTHER';
    expect(chooseRain(s, 'residential')).toBe('off');
    s.calamityId = 'CA01';
    s.outcome = { kind: 'defeat', endingId: 'X' };
    expect(chooseRain(s, 'residential')).toBe('off');
  });

  it('雨とラジオの波形は毎回同じで、音割れしない。雨はくり返しの継ぎ目がなめらか', () => {
    const rain = renderRain(8000);
    expect(rain).toEqual(renderRain(8000));
    expect(rain.length).toBe(8 * 8000);
    const peak = Math.max(...Array.from(rain, Math.abs));
    expect(peak).toBeLessThan(1);
    // 継ぎ目の段差は、ふだんの隣どうしの差と同じくらい
    let maxStep = 0;
    for (let i = 1; i < rain.length; i++) maxStep = Math.max(maxStep, Math.abs(rain[i]! - rain[i - 1]!));
    expect(Math.abs(rain[0]! - rain[rain.length - 1]!)).toBeLessThanOrEqual(maxStep);
    const radio = renderRadio(8000);
    expect(radio).toEqual(renderRadio(8000));
    expect(Math.max(...Array.from(radio, Math.abs))).toBeLessThanOrEqual(0.95);
  });
});
