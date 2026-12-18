import { describe, expect, it } from 'vitest';
import { canReserve, executeRound, startCombat } from '../../src/core/combat';
import { CONTENT } from '../../src/core/content';
import { applyEffect, availableQuestScenes, newRun, startEvent, step, visibleChoices } from '../../src/core/engine';
import { Rng } from '../../src/core/rng';
import { addCondition, changeDespair, type Ctx } from '../../src/core/rules';
import type { RunState } from '../../src/core/types';

const c = CONTENT;

function ctxOf(s: RunState): Ctx {
  return { s, c, rng: Rng.fromState(s.rng), changes: [] };
}

function inHub(seed = 1, ch = 'aoi', set = 'aoi_a'): RunState {
  let s = newRun(c, ch, set, seed);
  s = step(s, { type: 'begin' }, c);
  s = step(s, { type: 'ackNotice' }, c);
  return s;
}

describe('ラン生成とキャラ（T01・T22）', () => {
  it('選んだ特性セットの初期品だけが入る', () => {
    const a = newRun(c, 'aoi', 'aoi_a', 1);
    expect(a.equipment.weapon?.itemId).toBe('w_sturdy_tool');
    expect(a.equipment.accessory).toBeNull();
    const b = newRun(c, 'aoi', 'aoi_b', 1);
    expect(b.equipment.weapon).toBeNull();
    expect(b.equipment.accessory?.itemId).toBe('x_flashlight');
    expect(b.materials['battery']).toBe(2);
  });

  it('美穂（常連の顔）は店員を最初から解読している', () => {
    expect(newRun(c, 'miho', 'miho_a', 1).decoded).toContain('EN03');
    expect(newRun(c, 'miho', 'miho_b', 1).decoded).not.toContain('EN03');
  });

  it('基本レシピ6つを最初から知っている', () => {
    expect(newRun(c, 'aoi', 'aoi_a', 1).knownRecipes).toHaveLength(6);
  });
});

describe('決定性（T12）', () => {
  it('同じシードと同じ入力列なら同じ結果になる', () => {
    const run = (): RunState => {
      let s = inHub(77);
      s = step(s, { type: 'travel', to: 'residential' }, c);
      for (let i = 0; i < 3 && s.phase === 'area'; i++) s = step(s, { type: 'explore', careful: false }, c);
      return s;
    };
    expect(JSON.stringify(run())).toEqual(JSON.stringify(run()));
  });

  it('step は元の状態を書き換えない', () => {
    const s = inHub(3);
    const copy = JSON.stringify(s);
    step(s, { type: 'rest' }, c);
    expect(JSON.stringify(s)).toEqual(copy);
  });
});

describe('絶望値（T05）', () => {
  it('減少の合計は1ランで−40まで', () => {
    const s = inHub();
    s.despair = 90;
    const ctx = ctxOf(s);
    for (let i = 0; i < 20; i++) changeDespair(ctx, -4);
    expect(s.despairReductionTotal).toBe(40);
    expect(s.despair).toBe(50);
  });

  it('100で敗北（都市陥落）', () => {
    let s = inHub();
    s.despair = 99;
    s = step(s, { type: 'travel', to: 'residential' }, c);
    expect(s.phase).toBe('result');
    expect(s.outcome).toEqual({ kind: 'defeat', endingId: 'ED06' });
  });

  it('休息で絶望値+3、時間+2時間', () => {
    const s0 = inHub();
    const s1 = step(s0, { type: 'rest' }, c);
    expect(s1.despair - s0.despair).toBe(3);
    expect(s1.clock - s0.clock).toBe(120);
  });
});

describe('状態（T21）', () => {
  it('同時に4つまで。5つ目は代わりに体力−5', () => {
    const s = inHub();
    const ctx = ctxOf(s);
    for (const id of ['leg_cut', 'arm_bruise', 'sprain', 'tinnitus']) addCondition(ctx, id);
    expect(s.player.conditions).toHaveLength(4);
    addCondition(ctx, 'nightmare');
    expect(s.player.conditions).toHaveLength(4);
    expect(s.player.hp).toBe(15);
  });
});

describe('クラフト（T18）', () => {
  it('素材を消費して作り、30分ごとに絶望値+1（端数は持ち越し）', () => {
    let s = inHub();
    s.materials = { wood: 2, nails: 2 };
    const d0 = s.despair;
    s = step(s, { type: 'craft', recipeId: 'r_nail_bat' }, c); // 20分
    expect(s.inventory.some((e) => e.itemId === 'w_nail_bat')).toBe(true);
    expect(s.materials['wood']).toBe(1);
    expect(s.despair).toBe(d0);
    s = step(s, { type: 'craft', recipeId: 'r_nail_bat' }, c); // 合計40分
    expect(s.despair).toBe(d0 + 1);
  });

  it('素材が足りなければ作れない', () => {
    const s = inHub();
    s.materials = {};
    expect(() => step(s, { type: 'craft', recipeId: 'r_pipe_spear' }, c)).toThrow();
  });
});

describe('イベント（T09・T20）', () => {
  it('鍵付きの選択肢は条件を満たすまで選べない', () => {
    const s = inHub();
    s.locationId = 'shopping';
    s.phase = 'area';
    const ctx = ctxOf(s);
    startEvent(ctx, c.events.find((e) => e.id === 'ev_shop_super')!);
    const bag = visibleChoices(s, c).find((x) => x.id === 'bag');
    expect(bag?.lock?.label).toBe('［要：店員の解読］');
    expect(() => step(s, { type: 'choose', choiceId: 'bag' }, c)).toThrow();
    s.decoded.push('EN03');
    const after = step(s, { type: 'choose', choiceId: 'bag' }, c);
    expect(after.event?.result).not.toBeNull();
  });

  it('隠し状態はイベント開始時に確定し、選択で変わらない', () => {
    const s = inHub(5);
    const ctx = ctxOf(s);
    startEvent(ctx, c.events.find((e) => e.id === 'ev_res_door')!);
    const fixed = s.event?.hidden['door_occupant'];
    expect(['survivor', 'homecomer']).toContain(fixed);
    const t = step(s, { type: 'choose', choiceId: 'open' }, c);
    expect(t.event?.hidden['door_occupant']).toBe(fixed);
    expect(t.event?.nodeId).toBe(fixed === 'survivor' ? 'open_survivor' : 'open_homecomer');
  });

  it('同じイベントは回数制限を超えて出ない', () => {
    let s = inHub(11);
    s = step(s, { type: 'travel', to: 'residential' }, c);
    for (let i = 0; i < 60 && s.phase !== 'result'; i++) {
      if (s.phase === 'area') s = step(s, { type: 'explore', careful: true }, c);
      else if (s.phase === 'event') {
        if (s.event?.result) s = step(s, { type: 'continue' }, c);
        else {
          const ch = visibleChoices(s, c).find((x) => x.kind === 'auto')!;
          s = step(s, { type: 'choose', choiceId: ch.id }, c);
        }
      } else if (s.phase === 'combat') {
        s.combat!.over = 'fled';
        s = step(s, { type: 'continue' }, c);
      } else break;
      s.despair = 20;
    }
    for (const [id, n] of Object.entries(s.eventCounts)) {
      const ev = c.events.find((e) => e.id === id)!;
      expect(n).toBeLessThanOrEqual(ev.repeatPolicy.maxPerRun);
    }
  });
});

describe('戦闘（T03・T04）', () => {
  function inCombat(enemies: string[], distance: 'far' | 'mid' | 'contact' = 'contact'): RunState {
    const s = inHub(9);
    s.locationId = 'residential';
    const ctx = ctxOf(s);
    startCombat(ctx, { enemies, distance });
    s.rng = ctx.rng.toState();
    s.phase = 'combat';
    return s;
  }

  it('APを超える予約は拒否する', () => {
    const s = inCombat(['EN01']);
    const t = s.combat!.enemies[0]!.uid;
    expect(canReserve(s, c, [{ action: 'attack', target: t }, { action: 'attack', target: t }], { action: 'attack', target: t }).ok).toBe(false);
    expect(() => step(s, { type: 'combatExecute', actions: [{ action: 'strong', target: t }, { action: 'strong', target: t }] }, c)).toThrow();
  });

  it('距離が遠い敵には近接攻撃できない', () => {
    const s = inCombat(['EN01'], 'far');
    const t = s.combat!.enemies[0]!.uid;
    expect(canReserve(s, c, [], { action: 'attack', target: t }).ok).toBe(false);
    expect(s.combat!.enemies[0]!.intent).toBe('sprint');
  });

  it('疾走は1ラウンドで遠から接触まで詰める', () => {
    let s = inCombat(['EN01'], 'far');
    s = step(s, { type: 'combatExecute', actions: [{ action: 'guard' }] }, c);
    expect(s.combat!.enemies[0]!.distance).toBe('contact');
  });

  it('クエストの主からは逃げられない', () => {
    const s = inCombat(['BOSS_OLDMAN']);
    expect(s.combat!.bossFight).toBe(true);
    expect(canReserve(s, c, [], { action: 'flee' }).ok).toBe(false);
  });

  it('解読前は「残響に応える」が使えず、解読後は使える。同じ敵には2回まで', () => {
    const s = inCombat(['EN01']);
    const t = s.combat!.enemies[0]!.uid;
    expect(canReserve(s, c, [], { action: 'answer', target: t }).ok).toBe(false);
    s.combat!.enemies[0]!.decoded = true;
    expect(canReserve(s, c, [], { action: 'answer', target: t }).ok).toBe(true);
    expect(canReserve(s, c, [{ action: 'answer', target: t }, { action: 'answer', target: t }], { action: 'answer', target: t }).ok).toBe(false);
  });

  it('応えると敵が止まる', () => {
    let s = inCombat(['EN01']);
    s.decoded.push('EN01');
    s.combat!.enemies[0]!.decoded = true;
    const t = s.combat!.enemies[0]!.uid;
    s = step(s, { type: 'combatExecute', actions: [{ action: 'answer', target: t }] }, c);
    expect(s.combat!.roundLog.join('\n')).toContain('おかえり');
  });

  it('騒音による増援は1戦闘で最大2回', () => {
    const s = inCombat(['BOSS_OLDMAN']);
    s.player.hp = 999;
    s.player.hpMax = 999;
    s.player.mind = 999;
    s.player.mindMax = 999;
    let cur = s;
    for (let i = 0; i < 12 && !cur.combat?.over; i++) {
      cur.combat!.noise = 10;
      cur = step(cur, { type: 'combatExecute', actions: [{ action: 'aim' }] }, c);
    }
    expect(cur.combat!.reinforcements).toBeLessThanOrEqual(2);
    expect(cur.combat!.enemies.length).toBeLessThanOrEqual(3);
  });

  it('体力0で敗北', () => {
    const s = inCombat(['EN04']);
    s.player.hp = 1;
    const ctx = ctxOf(s);
    s.combat!.enemies[0]!.intent = 'bite';
    executeRound(ctx, [{ action: 'aim' }]);
    expect(s.combat!.over).toBe('lose');
    expect(s.outcome?.endingId).toBe('ED08');
  });
});

describe('クエスト（T06・T17）', () => {
  it('ボス戦を始めると、未達成のサブクエストは消える', () => {
    const s = inHub();
    s.quest.sub = 'active';
    s.quest.subStageId = 's1';
    const ctx = ctxOf(s);
    applyEffect(ctx, { type: 'combat', enemies: ['BOSS_OLDMAN'], distance: 'mid' });
    expect(s.quest.sub).toBe('expired');
  });

  it('サブクエストはアクティブなときだけ、そのエリアで進められる', () => {
    const s = inHub();
    s.locationId = 'shopping';
    expect(availableQuestScenes(s, c)).toHaveLength(0);
    s.quest.sub = 'active';
    s.quest.subStageId = 's1';
    expect(availableQuestScenes(s, c).map((x) => x.id)).toEqual(['s1']);
  });

  it('クエスト完了は一度だけ反映され、崩壊も1回だけ起きる', () => {
    const s = inHub();
    const ctx = ctxOf(s);
    const d0 = s.despair;
    applyEffect(ctx, { type: 'quest', action: 'complete' });
    applyEffect(ctx, { type: 'quest', action: 'complete' });
    expect(s.parts).toEqual(['belt']);
    expect(s.worldChanges).toHaveLength(1);
    expect(s.notices).toHaveLength(2);
    const wc = c.worldChanges.find((w) => w.id === s.worldChanges[0])!;
    expect(s.despair).toBe(d0 + 6 + wc.despairDelta);
    expect(s.outcome?.kind).toBe('clear');
  });

  it('サブクエストを達成していると特殊結末になる', () => {
    const s = inHub();
    s.quest.sub = 'done';
    const ctx = ctxOf(s);
    applyEffect(ctx, { type: 'quest', action: 'complete' });
    expect(s.quest.endingId).toBe('special');
  });
});
