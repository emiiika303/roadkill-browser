import { describe, expect, it } from 'vitest';
import { CONTENT } from '../../src/core/content';
import { newRun } from '../../src/core/engine';
import type { CombatState, Command, EnemyState, RunState } from '../../src/core/types';
import { chooseRain, isRainy } from '../../src/ui/audio/choose';
import { type Cue, cueTimeline, soundCues } from '../../src/ui/audio/cues';
import { SFX } from '../../src/sound/data/sfx';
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

describe('効果音のきっかけ（新しい音源の効果音）', () => {
  it('部品・レベルアップ・脱出・ラジオ', () => {
    const a = run();
    const b = clone(a);
    b.parts.push('battery');
    a.phase = b.phase = 'hub';
    b.player.pendingLevelUps += 1;
    b.outcome = { kind: 'clear', endingId: 'ED01' };
    expect(soundCues(a, b, NOOP, c)).toEqual(['levelUp', 'itemGet', 'questDone']);
    expect(soundCues(a, clone(a), { type: 'baseAction', action: 'news' }, c)).toEqual(['radio']);
  });

  it('体力が減れば「被ダメージ」、感染したら続けて「感染進行」。負けたら「プレイヤー死亡」', () => {
    const a = run();
    a.combat = combat([enemy(echo.id, 1)]);
    const b = clone(a);
    b.player.hp -= 2;
    expect(soundCues(a, b, NOOP, c)).toEqual(['damage']);
    b.player.infection = 5;
    expect(soundCues(a, b, NOOP, c)).toEqual(['damage', 'infection']);
    const d = clone(a);
    d.outcome = { kind: 'defeat', endingId: 'ED02' };
    expect(soundCues(a, d, NOOP, c)).toContain('death');
  });

  it('攻撃：素手・刃物・鈍器の音と、当たったか（強攻撃が当たればクリティカル）。倒せば「敵撃破」', () => {
    const a = run();
    a.combat = combat([enemy(echo.id, 1, { hp: 5 })]);
    const hitB = clone(a);
    hitB.combat!.enemies[0]!.hp = 2;
    const attack: Command = { type: 'combatExecute', actions: [{ action: 'attack', target: 1 } as never] };
    const strong: Command = { type: 'combatExecute', actions: [{ action: 'strong', target: 1 } as never] };
    a.equipment.weapon = null;
    expect(soundCues(a, hitB, attack, c)).toEqual(['punch', 'hit']);
    a.equipment.weapon = { itemId: 'w_machete', qty: 1 };
    expect(soundCues(a, hitB, strong, c)).toEqual(['blade', 'critical']);
    a.equipment.weapon = { itemId: 'w_iron_pipe', qty: 1 };
    expect(soundCues(a, clone(a), attack, c)).toEqual(['blunt', 'miss']);
    const killB = clone(a);
    killB.combat!.enemies[0]!.dead = true;
    killB.combat!.enemies[0]!.hp = 0;
    expect(soundCues(a, killB, attack, c)).toEqual(['blunt', 'hit', 'kill']);
    // 最後の1体：倒れる音だけを響かせる（「戦闘終了」とレベルアップの音は重ねない）
    killB.combat!.over = 'win';
    killB.player.pendingLevelUps++;
    expect(soundCues(a, killB, attack, c)).toEqual(['blunt', 'hit', 'lastFall']);
    // レベルアップの音は、結果の画面を閉じるときに鳴らす
    killB.combat!.result = { levels: 1 } as never;
    const next = clone(killB);
    next.combat = null;
    killB.phase = 'combat';
    next.phase = 'area';
    expect(soundCues(killB, next, { type: 'continue' }, c)).toEqual(['levelUp']);
    // 2つ続けて上がったら、1つ選んだあとにもう一度鳴る。選び終わったら鳴らない
    next.player.pendingLevelUps = 2;
    next.player.level = 3;
    const one = clone(next);
    one.player.pendingLevelUps = 1;
    const none = clone(next);
    none.player.pendingLevelUps = 0;
    const pick: Command = { type: 'levelUp', choice: 'hp' };
    expect(soundCues(next, one, pick, c)).toEqual(['levelUp']);
    expect(soundCues(one, none, pick, c)).toEqual([]);
  });

  it('守って体力が減らなければ「回避」', () => {
    const a = run();
    a.combat = combat([enemy(echo.id, 1)]);
    expect(soundCues(a, clone(a), { type: 'combatExecute', actions: [{ action: 'guard' } as never] }, c)).toEqual(['dodge']);
  });

  it('戦闘の始まり：エコーズなら「感染者出現」、襲撃・不意打ちなら「危険警告」、人間だけなら鳴らさない。勝つ・逃げると「戦闘終了」', () => {
    const a = run();
    const b = clone(a);
    b.combat = combat([enemy(echo.id, 1)]);
    expect(soundCues(a, b, NOOP, c)).toEqual(['appear']);
    b.combat.raid = true;
    expect(soundCues(a, b, NOOP, c)).toEqual(['warning']);
    const human = c.enemies.find((e) => e.human)!;
    const h = clone(a);
    h.combat = combat([enemy(human.id, 1)]);
    expect(soundCues(a, h, NOOP, c)).toEqual([]);
    const fight = clone(b);
    fight.combat!.raid = false;
    const won = clone(fight);
    won.combat!.over = 'win';
    expect(soundCues(fight, won, NOOP, c)).toEqual(['battleEnd']);
  });

  it('火炎瓶・増援・叫び声', () => {
    const a = run();
    a.combat = combat([enemy(screamer.id, 1, { intent: 'grab' as EnemyState['intent'] })]);
    const b = clone(a);
    b.combat!.reinforcements = 1;
    const cmd: Command = { type: 'combatExecute', actions: [{ action: 'throw' }] };
    expect(soundCues(a, b, cmd, c)).toEqual(['molotov', 'scream', 'appear']);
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

  it('移動は足音、拠点の出入りはドア。探索で物が増えたら「物資発見」、道具を使ったら「アイテム使用」', () => {
    const a = run();
    a.locationId = 'residential';
    const walk = clone(a);
    walk.locationId = 'shopping';
    expect(soundCues(a, walk, { type: 'travel', to: 'shopping' }, c)).toEqual(['step']);
    const home = clone(a);
    home.locationId = 'base';
    expect(soundCues(a, home, { type: 'travel', to: 'base' }, c)).toEqual(['door']);
    const got = clone(a);
    got.materials['m_cloth'] = (got.materials['m_cloth'] ?? 0) + 1;
    expect(soundCues(a, got, { type: 'explore', careful: false }, c)).toEqual(['found']);
    const used = clone(got);
    used.materials['m_cloth'] = (used.materials['m_cloth'] ?? 0) - 1;
    expect(soundCues(got, used, { type: 'useItem', index: 0 }, c)).toEqual(['itemUse']);
  });

  it('絶望値の段階・感染の段階が上がる、依頼をやりとげる', () => {
    const a = run();
    a.despair = 24;
    const b = clone(a);
    b.despair = 25;
    expect(soundCues(a, b, NOOP, c)).toEqual(['despairUp']);
    const q = clone(a);
    q.quests = a.quests.map((x) => ({ ...x }));
    if (q.quests[0]) q.quests[0].done = true;
    expect(soundCues(a, q, NOOP, c)).toEqual(['questDone']);
  });

  it('鳴らす音はどれも新しい音源にある（ラジオは環境音）', () => {
    const ids: Cue[] = ['punch', 'blade', 'blunt', 'hit', 'miss', 'critical', 'damage', 'dodge', 'appear', 'scream', 'kill', 'lastFall', 'battleEnd', 'molotov', 'step', 'door', 'found', 'itemGet', 'itemUse', 'warning', 'infection', 'despairUp', 'questDone', 'death', 'levelUp', 'recruit', 'companionLost'];
    for (const id of ids) expect(SFX[id]).toBeDefined();
  });
});

describe('音を鳴らす順番', () => {
  const order = (cues: Cue[]): Cue[] => cueTimeline(cues).map((x) => x.cue);

  it('武器 → 当たった音 → 反撃 の順に、間をあけて鳴らす。とどめは最後', () => {
    const line = cueTimeline(['blunt', 'critical', 'lastFall', 'damage']);
    expect(line.map((x) => x.cue)).toEqual(['blunt', 'critical', 'damage', 'lastFall']);
    expect(line[0]?.at).toBe(0);
    for (let i = 1; i < line.length; i++) expect(line[i]!.at - line[i - 1]!.at).toBeGreaterThanOrEqual(150);
    // 反撃の音は、ふつうの攻撃なら半秒以内に鳴る
    expect(cueTimeline(['blade', 'hit', 'damage'])[2]!.at).toBeLessThan(500);
  });

  it('外れたら打撃の音は鳴らさず、倒れたら最後の一撃と倒れる音だけ。1つだけならすぐ鳴る', () => {
    expect(order(['blunt', 'miss', 'damage'])).toEqual(['miss', 'damage']);
    expect(order(['blunt', 'hit', 'damage', 'infection', 'death'])).toEqual(['damage', 'death']);
    expect(cueTimeline(['found'])).toEqual([{ cue: 'found', at: 0 }]);
    expect(cueTimeline(['radio', 'despairUp']).every((x) => x.at === 0)).toBe(true);
    expect(cueTimeline([])).toEqual([]);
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
    expect(isRainy(s)).toBe(false);
    s.calamityId = 'CA01';
    expect(isRainy(s)).toBe(true);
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
