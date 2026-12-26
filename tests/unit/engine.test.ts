import { describe, expect, it } from 'vitest';
import { canReserve, executeRound, startCombat } from '../../src/core/combat';
import { applyEffect, availableQuestStages, canBaseAction, canRepair, canRest, craftMinutes, escapeRoutes, findPath, questState, startEvent, step, travelCost, visibleChoices } from '../../src/core/engine';
import { Rng } from '../../src/core/rng';
import { addCondition, chanceAtLeast, changeDespair, type Ctx, effectiveStat, gainXp, individualKnown, revealStep } from '../../src/core/rules';
import type { RunState } from '../../src/core/types';
import { BASE_CONTENT, foundRun } from './fixtures';

const c = BASE_CONTENT;

function ctxOf(s: RunState): Ctx {
  return { s, c, rng: Rng.fromState(s.rng), changes: [] };
}

function inHub(seed = 1, ch = 'aoi', set = 'aoi_a'): RunState {
  let s = foundRun(c, ch, set, seed);
  s = step(s, { type: 'begin' }, c);
  s = step(s, { type: 'ackNotice' }, c);
  return s;
}

/** ガレージのクエストを進めている状態にする（クエストの効果は「今のクエスト」に効く） */
function garage(s: RunState): ReturnType<typeof questState> {
  s.currentQuestId = 'q_garage';
  return questState(s, 'q_garage');
}

describe('ラン生成とキャラ（T01・T22）', () => {
  it('選んだ特性セットの初期品だけが入る', () => {
    const a = foundRun(c, 'aoi', 'aoi_a', 1);
    expect(a.equipment.weapon?.itemId).toBe('w_sturdy_tool');
    expect(a.equipment.accessory).toBeNull();
    const b = foundRun(c, 'aoi', 'aoi_b', 1);
    expect(b.equipment.weapon).toBeNull();
    expect(b.equipment.accessory?.itemId).toBe('x_flashlight');
    expect(b.materials['battery']).toBe(2);
  });

  it('美穂（常連の顔）は店員を最初から解読している', () => {
    expect(foundRun(c, 'miho', 'miho_a', 1).decoded).toContain('EN03');
    expect(foundRun(c, 'miho', 'miho_b', 1).decoded).not.toContain('EN03');
  });

  it('基本レシピ6つと、料理4つを最初から知っている', () => {
    expect(foundRun(c, 'aoi', 'aoi_a', 1).knownRecipes).toHaveLength(10);
  });
});

describe('決定性（T12）', () => {
  it('同じシードと同じ入力列なら同じ結果になる', () => {
    const run = (): RunState => {
      let s = inHub(77);
      s = step(s, { type: 'travel', to: 'residential' }, c);
      for (let i = 0; i < 3 && s.phase === 'area'; i++) s = step(s, { type: 'explore' }, c);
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

  it('休息で絶望値+6、時間+6時間。体力+10、精神力+7（悪夢なら半分）', () => {
    const s0 = inHub();
    const s1 = step(s0, { type: 'rest' }, c);
    expect(s1.despair - s0.despair).toBe(6);
    expect(s1.clock - s0.clock).toBe(360);
    const tired = inHub();
    tired.player.hp = 5;
    tired.player.mind = 5;
    tired.player.fatigue = 2;
    const a = step(tired, { type: 'rest' }, c);
    expect([a.player.hp, a.player.mind, a.player.fatigue]).toEqual([15, 12, 0]);
    addCondition(ctxOf(tired), 'nightmare');
    expect(step(tired, { type: 'rest' }, c).player.mind).toBe(8);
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
  it('素材を消費して作り、30分ごとに絶望値+1', () => {
    let s = inHub();
    s.materials = { wood: 2, nails: 2 };
    const d0 = s.despair;
    s = step(s, { type: 'craft', recipeId: 'r_nail_bat' }, c);
    expect(s.inventory.some((e) => e.itemId === 'w_nail_bat')).toBe(true);
    expect(s.materials['wood']).toBe(1);
    expect(s.despair).toBe(d0 + 1);
    s = step(s, { type: 'craft', recipeId: 'r_nail_bat' }, c);
    expect(s.despair).toBe(d0 + 2);
  });

  it('拓也［機械いじり］は、60分の物が30分に、30分の物は時間がかからない。料理は変わらない（C81）', () => {
    let s = inHub(1, 'takuya', 'takuya_b');
    expect([craftMinutes(s, c, 'r_bumper'), craftMinutes(s, c, 'r_nail_bat'), craftMinutes(s, c, 'r_tea')]).toEqual([30, 0, 30]);
    s.materials = { wood: 1, nails: 1 };
    const { clock, despair } = s;
    s = step(s, { type: 'craft', recipeId: 'r_nail_bat' }, c);
    expect([s.clock, s.despair]).toEqual([clock, despair]);
    expect(s.lastResult?.text).not.toContain('分）');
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
      if (s.phase === 'area') s = step(s, { type: 'explore' }, c);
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
  function inCombat(enemies: string[], start: 'first' | 'normal' | 'ambush' = 'normal'): RunState {
    const s = inHub(9);
    s.locationId = 'residential';
    const ctx = ctxOf(s);
    startCombat(ctx, { enemies, start });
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

  it('先制：最初のターン、敵は動かない', () => {
    const s = inCombat(['EN01'], 'first');
    expect(s.combat!.opening).toBe('first');
    expect(s.combat!.enemies[0]!.intent).toBe('stunned');
    const hp = s.player.hp;
    const t = step(s, { type: 'combatExecute', actions: [{ action: 'aim' }] }, c);
    expect(t.player.hp).toBe(hp);
  });

  it('不意打ち：始まった瞬間に敵が1回攻撃してくる。［サバイバーの勘］なら防げる', () => {
    const s = inCombat(['EN01'], 'ambush');
    expect(s.combat!.opening).toBe('ambush');
    expect(s.player.hp).toBeLessThan(20);
    const b = foundRun(c, 'aoi', 'aoi_b', 9);
    b.locationId = 'residential';
    const ctx = ctxOf(b);
    startCombat(ctx, { enemies: ['EN01'], start: 'ambush' });
    expect(b.combat!.opening).toBe('normal');
    expect(b.player.hp).toBe(20);
  });

  it('突き飛ばす・構えるを選んだターンは、強攻撃を選べない（AP11でも）', () => {
    const s = inCombat(['EN01']);
    const t = s.combat!.enemies[0]!.uid;
    expect(canReserve(s, c, [{ action: 'guard' }], { action: 'strong', target: t }).ok).toBe(false);
    expect(canReserve(s, c, [{ action: 'push', target: t }], { action: 'strong', target: t }).ok).toBe(false);
    expect(canReserve(s, c, [{ action: 'guard' }], { action: 'attack', target: t }).ok).toBe(true);
  });

  it('構える：このターンに受けるダメージを半分にする（端数切り捨て）', () => {
    const hit = (action: 'guard' | 'aim'): number => {
      const s = inCombat(['EN01']);
      const e = s.combat!.enemies[0]!;
      e.intent = 'bite';
      e.rage = 4; // 攻撃力2＋激昂4＝6
      const hp = s.player.hp;
      const t = step(s, { type: 'combatExecute', actions: [{ action }] }, c);
      return hp - t.player.hp;
    };
    expect(hit('aim')).toBe(6);
    expect(hit('guard')).toBe(3);
  });

  it('距離はない：どの敵にもすぐ攻撃できる', () => {
    const s = inCombat(['EN01']);
    const t = s.combat!.enemies[0]!.uid;
    expect(canReserve(s, c, [], { action: 'attack', target: t }).ok).toBe(true);
    expect(canReserve(s, c, [], { action: 'push', target: t }).ok).toBe(true);
  });

  it('クエストの主からは逃げられない', () => {
    const s = inCombat(['BOSS_OLDMAN']);
    expect(s.combat!.bossFight).toBe(true);
    expect(canReserve(s, c, [], { action: 'flee' }).ok).toBe(false);
  });

  it('残響に応える：正解なら止まり、同じ敵には2回まで', () => {
    let s = inCombat(['EN01']);
    const t = s.combat!.enemies[0]!.uid;
    const right = s.combat!.enemies[0]!.answer;
    expect(right[0]).toBe(0);
    expect(canReserve(s, c, [], { action: 'answer', target: t, sequence: right }).ok).toBe(true);
    expect(canReserve(s, c, [], { action: 'answer', target: t, sequence: [0] }).ok).toBe(false);
    const two = [
      { action: 'answer' as const, target: t, sequence: right },
      { action: 'answer' as const, target: t, sequence: right },
    ];
    expect(canReserve(s, c, two, { action: 'answer', target: t, sequence: right }).ok).toBe(false);
    s = step(s, { type: 'combatExecute', actions: [{ action: 'answer', target: t, sequence: right }] }, c);
    expect(s.combat!.roundLog.join('\n')).toContain('おかえり');
    expect(s.combat!.enemies[0]!.intent).toBe('stunned');
    expect(s.decoded).toContain('EN01');
  });

  it('残響に応える：間違えると激昂して攻撃力が上がる', () => {
    let s = inCombat(['EN01']);
    const t = s.combat!.enemies[0]!.uid;
    s = step(s, { type: 'combatExecute', actions: [{ action: 'answer', target: t, sequence: [4, 4] }] }, c);
    expect(s.combat!.enemies[0]!.rage).toBe(2);
    expect(s.combat!.roundLog.join('\n')).toContain('激昂');
  });

  it('観察に成功するたびに、その1体の応え方が1手ずつ分かる', () => {
    const s = inCombat(['EN01']);
    const ctx = ctxOf(s);
    const e = s.combat!.enemies[0]!;
    expect(revealStep(ctx, e)).toBe(0);
    expect(s.decoded).toContain('EN01'); // 1手目（正体）が分かれば、種類として解読済み
    expect(revealStep(ctx, e)).toBe(e.answer[1]);
    expect(revealStep(ctx, e)).toBeNull();
  });

  it('最初の手は種類ごとに同じ、2手目は1体ごとに違う。種類の知識で分かるのは最初の手だけ', () => {
    const seconds = new Set<number>();
    for (let seed = 1; seed <= 40; seed++) {
      const s = inHub(seed);
      s.locationId = 'residential';
      const ctx = ctxOf(s);
      startCombat(ctx, { enemies: ['EN01'], start: 'normal' });
      const e = s.combat!.enemies[0]!;
      expect(e.answer[0]).toBe(0);
      seconds.add(e.answer[1]!);
      // 解読済みでも、分かっているのは1手目まで
      s.decoded.push('EN01');
      s.echoKnown['EN01'] = 1;
      expect(individualKnown(s, c, e)).toBe(1);
    }
    expect(seconds.size).toBeGreaterThan(1);
  });

  it('ボスの応え方は固定（手紙で全部分かる）', () => {
    const s = inCombat(['BOSS_OLDMAN']);
    const ctx = ctxOf(s);
    expect(s.combat!.enemies[0]!.answer).toEqual([0, 1, 2]);
    applyEffect(ctx, { type: 'decode', enemyId: 'BOSS_OLDMAN' });
    expect(individualKnown(s, c, s.combat!.enemies[0]!)).toBe(3);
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
    s.combat!.enemies[0]!.stun = 0;
    executeRound(ctx, [{ action: 'aim' }]);
    expect(s.combat!.over).toBe('lose');
    expect(s.outcome?.endingId).toBe('ED08');
  });
});

describe('クエスト（T02・T06・T17）', () => {
  it('ランごとに部品5種のクエストが1本ずつ選ばれる', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const s = foundRun(c, 'aoi', 'aoi_a', seed);
      expect(s.quests).toHaveLength(c.parts.length);
      const parts = s.quests.map((q) => c.quests.find((x) => x.id === q.questId)!.partId);
      expect(new Set(parts).size).toBe(c.parts.length);
    }
  });

  it('ボス戦を始めると、そのクエストの未達成のサブクエストは消える', () => {
    const s = inHub();
    s.currentQuestId = 'q_delivery';
    const q = questState(s, 'q_delivery');
    q.sub = 'active';
    q.subStageId = 's1';
    const other = s.quests.find((x) => x.questId === 'q_bus')!;
    other.sub = 'active';
    applyEffect(ctxOf(s), { type: 'combat', enemies: ['BOSS_OLDMAN'], start: 'normal' });
    expect(q.sub).toBe('expired');
    expect(other.sub).toBe('active');
  });

  it('依頼は拠点から出発する。どのクエストの場面も選べ、サブはアクティブなときだけ', () => {
    let s = inHub();
    const first = availableQuestStages(s, c);
    expect(first.filter((x) => x.sub)).toHaveLength(0);
    expect(new Set(first.map((x) => x.questId)).size).toBe(c.parts.length);
    const q = questState(s, 'q_delivery');
    q.sub = 'active';
    q.subStageId = 's1';
    expect(availableQuestStages(s, c).some((x) => x.questId === 'q_delivery' && x.sub && x.stage.id === 's1')).toBe(true);
    s.player.hp = 999;
    s.player.hpMax = 999;
    s = step(s, { type: 'questDepart', questId: 'q_delivery', stageId: 's1' }, c);
    expect(s.locationId).toBe('residential');
    // 途中で遭遇しても、戦闘のあとで場面が始まる
    if (s.phase === 'combat') {
      s.combat!.over = 'fled';
      s = step(s, { type: 'continue' }, c);
    }
    expect(s.phase).toBe('event');
    expect(s.event?.eventId).toBe('ev_q_deliv_s1');
    expect(s.currentQuestId).toBe('q_delivery');
  });

  it('エリアにいるときも依頼へ直接向かえる。その場所にいれば移動せずに始まる', () => {
    let s = inHub();
    s.phase = 'area';
    const main = availableQuestStages(s, c).find((x) => x.questId === 'q_garage' && !x.sub)!;
    s.locationId = main.stage.area;
    const t0 = s.clock;
    const d0 = s.despair;
    s = step(s, { type: 'questDepart', questId: 'q_garage', stageId: main.stage.id }, c);
    expect(s.phase).toBe('event');
    expect(s.event?.eventId).toBe(main.stage.eventId);
    expect(s.clock - t0).toBe(30);
    expect(s.despair).toBe(d0);
    // 別のエリアの依頼へは、移動してから始まる
    let r = inHub();
    r.phase = 'area';
    r.locationId = 'residential';
    r.player.hp = 999;
    r.player.hpMax = 999;
    const hosp = availableQuestStages(r, c).find((x) => x.stage.area !== 'residential' && !x.sub)!;
    r = step(r, { type: 'questDepart', questId: hosp.questId, stageId: hosp.stage.id }, c);
    expect(r.locationId).toBe(hosp.stage.area);
    if (r.phase === 'combat') {
      r.combat!.over = 'fled';
      r = step(r, { type: 'continue' }, c);
    }
    expect(r.phase).toBe('event');
    expect(r.currentQuestId).toBe(hosp.questId);
  });

  it('都市マップ：遠くの地点へは通る区間の分だけ時間がかかり、絶望値は1回の移動で+1。封鎖中の地点へは行けない', () => {
    const s = inHub();
    s.locationId = 'residential';
    expect(travelCost(s, c, 'shopping')?.despair).toBe(1);
    const far = travelCost(s, c, 'highway');
    expect(far?.path).toHaveLength(3);
    expect(far?.despair).toBe(1);
    expect(far?.minutes).toBe(60);
    expect(findPath(c, 'residential', 'police')).toBeNull();
  });

  it('大規模火災で道がふさがると、遠回りになる', () => {
    const s = inHub();
    s.locationId = 'residential';
    expect(travelCost(s, c, 'hospital')?.path).toHaveLength(2);
    s.worldChanges.push('WC07');
    expect(travelCost(s, c, 'hospital')?.path).toHaveLength(3);
  });

  it('クエスト完了は一度だけ反映され、崩壊も1回だけ起きる。結末はイベントが指定する', () => {
    const s = inHub();
    const q = garage(s);
    const ctx = ctxOf(s);
    const d0 = s.despair;
    applyEffect(ctx, { type: 'quest', action: 'complete', ending: 'normal' });
    // 同じクエストをもう一度完了しようとしても、何も起きない（連打・再読込の対策）
    s.currentQuestId = 'q_garage';
    applyEffect(ctx, { type: 'quest', action: 'complete', ending: 'special' });
    s.currentQuestId = null;
    expect(q.done).toBe(true);
    expect(q.endingId).toBe('normal');
    expect(s.parts).toEqual(['belt']);
    expect(s.worldChanges).toHaveLength(1);
    // 部品を手に入れると、必ず下がる（B は−3）。街の崩壊では動かない
    expect(s.despair).toBe(d0 - 3);
    expect(s.outcome).toBeNull();
    expect(s.currentQuestId).toBeNull();
  });

  it('5本のクエストで、崩壊は毎回ちがうものが1件ずつ起きる', () => {
    const s = inHub(7);
    for (const qs of s.quests) {
      s.currentQuestId = qs.questId;
      applyEffect(ctxOf(s), { type: 'quest', action: 'complete', ending: 'normal' });
    }
    expect(s.parts).toHaveLength(5);
    expect(s.worldChanges).toHaveLength(5);
    expect(new Set(s.worldChanges).size).toBe(5);
  });

  it('特殊結末（A）は絶望値が下がる', () => {
    const a = inHub();
    garage(a);
    const b = structuredClone(a);
    applyEffect(ctxOf(a), { type: 'quest', action: 'complete', ending: 'special' });
    applyEffect(ctxOf(b), { type: 'quest', action: 'complete', ending: 'normal' });
    expect(a.despair).toBeLessThan(b.despair);
    expect(questState(a, 'q_garage').endingId).toBe('special');
  });
});

describe('車の修理と脱出（T08・GDD 9.5〜9.7）', () => {
  it('部品が5つ揃うまで修理できない', () => {
    const s = inHub();
    expect(canRepair(s, c).ok).toBe(false);
    s.parts = c.parts.map((p) => p.id);
    expect(canRepair(s, c).ok).toBe(true);
  });

  it('修理に失敗しても、もう一度挑戦できる。成功すると脱出できる', () => {
    let s = inHub();
    s.parts = c.parts.map((p) => p.id);
    s.player.stats.INT = 3;
    for (let i = 0; i < 30 && !s.vehicle.repaired; i++) s = step(s, { type: 'repair' }, c);
    expect(s.vehicle.repaired).toBe(true);
    expect(s.vehicle.repairTries).toBeGreaterThan(0);
    s = step(s, { type: 'escape', routeId: 'north' }, c);
    expect(s.phase).toBe('event');
    expect(s.event?.eventId).toBe('ev_escape_north');
  });

  it('崩壊で道がふさがっても、脱出ルートは最低1本は必ず通れる', () => {
    const s = inHub();
    for (const wc of c.worldChanges) s.worldChanges.push(wc.id);
    expect(escapeRoutes(s, c).some((r) => r.open)).toBe(true);
    expect(escapeRoutes(s, c).find((r) => r.route.id === 'south')?.open).toBe(false);
  });

  it('脱出の効果でランが終わる（仲間なしならED03、ED01は記録のタグ）', () => {
    const s = inHub();
    s.parts = c.parts.map((p) => p.id);
    s.vehicle.repaired = true;
    startEvent(ctxOf(s), c.events.find((e) => e.id === 'ev_escape_north')!);
    applyEffect(ctxOf(s), { type: 'escape' });
    expect(s.outcome?.kind).toBe('clear');
    expect(s.outcome?.endingId).toBe('ED03');
    expect(s.outcome?.tags).toContain('ED01');
  });

  it('危険なルートでは、最後の危機の戦闘に敵が1体加わる', () => {
    const s = inHub();
    s.worldChanges.push('WC10');
    const ctx = ctxOf(s);
    startEvent(ctx, c.events.find((e) => e.id === 'ev_escape_north')!);
    applyEffect(ctx, { type: 'combat', enemies: ['EN13'], start: 'normal' });
    expect(s.combat?.enemies.map((e) => e.enemyId)).toEqual(['EN13', 'EN02']);
  });
});

describe('拠点襲撃（GDD 3.4の簡易版）', () => {
  const restUntilRaid = (barricade: number): RunState | null => {
    for (let seed = 1; seed <= 40; seed++) {
      let s = inHub(seed);
      s.despair = 80;
      s.base.barricade = barricade;
      s = step(s, { type: 'rest' }, c);
      if (s.phase === 'combat') return s;
    }
    return null;
  };

  it('絶望値75以上で休むと襲われることがある。バリケードで敵が減り、2段階なら先制できる', () => {
    const a = restUntilRaid(0);
    expect(a?.combat?.raid).toBe(true);
    expect(a?.combat?.enemies).toHaveLength(2);
    const b = restUntilRaid(2);
    expect(b?.combat?.enemies).toHaveLength(1);
    expect(b?.combat?.opening).toBe('first');
  });

  it('襲撃は1クエストに1回まで。絶望値75未満では起きない', () => {
    let s = inHub(3);
    for (let i = 0; i < 10; i++) {
      s.despair = 60;
      s = step(s, { type: 'rest' }, c);
    }
    expect(s.stats.battles).toBe(0);
    let r = restUntilRaid(0)!;
    expect(r.base.raided).toBe(true);
    r.combat!.over = 'win';
    r = step(r, { type: 'continue' }, c);
    const battles = r.stats.battles;
    for (let i = 0; i < 10 && r.phase === 'hub'; i++) {
      r.despair = 80;
      r = step(r, { type: 'rest' }, c);
    }
    expect(r.stats.battles).toBe(battles);
    expect(r.phase).toBe('hub');
  });
});

describe('失血・感染と休息（GDD C82）', () => {
  it('失血中は休めない。「傷口を縛る」で必ず止まり、休めるようになる', () => {
    for (const cloth of [0, 2]) {
      const s = inHub();
      s.materials = { cloth };
      s.player.hp = 8;
      addCondition(ctxOf(s), 'bleeding');
      expect(canRest(s, c)).toEqual({ ok: false, reason: '血が、止まらない。\nこのまま眠れば、目は覚めない。' });
      expect(() => step(s, { type: 'rest' }, c)).toThrow();
      const t = step(s, { type: 'baseAction', action: 'tend' }, c);
      expect(t.clock - s.clock).toBe(30);
      expect(t.despair).toBe(s.despair);
      expect(t.player.conditions).toEqual([]);
      expect(t.materials['cloth']).toBe(cloth ? 1 : 0);
      expect(t.player.hp).toBe(cloth ? 8 : 7);
      expect(canRest(t, c).ok).toBe(true);
      expect(canBaseAction(t, c, 'tend').ok).toBe(false);
    }
  });

  it('何も持たず、体力1で、状態が4つ重なっていても、縛れば手詰まりにならない', () => {
    const s = inHub();
    Object.assign(s, { inventory: [], materials: {}, despair: 99 });
    s.player.hp = 1;
    for (const id of ['bleeding', 'leg_cut', 'rib_crack', 'nightmare']) addCondition(ctxOf(s), id);
    s.base.used = ['bath', 'news', 'cook'];
    // 次に体力が減る1分前でも、先に血を止める
    s.clock += 59 - (s.clock % 60);
    const t = step(s, { type: 'baseAction', action: 'tend' }, c);
    expect(t.phase).toBe('hub');
    expect(t.player.hp).toBe(1);
    t.despair = 50;
    expect(step(t, { type: 'rest' }, c).player.hp).toBe(11);
  });

  it('感染中は休めない。休み始める時に抑制薬が効いていれば、休める', () => {
    const s = inHub();
    s.player.infection = 30;
    expect(canRest(s, c).reason).toContain('眠るのが怖い');
    expect(() => step(s, { type: 'rest' }, c)).toThrow();
    // 休めなくても、出かける・料理・入浴はできる
    expect(canBaseAction(s, c, 'bath').ok).toBe(true);
    expect(step(s, { type: 'travel', to: 'residential' }, c).phase).not.toBe('hub');
    s.inventory = [{ itemId: 'm_suppressant', qty: 1 }];
    const t = step(s, { type: 'useItem', index: 0 }, c);
    expect(canRest(t, c).ok).toBe(true);
    expect(step(t, { type: 'rest' }, c).player.infection).toBe(30);
    // 途中で切れてもよい（残り1分）
    t.player.suppressedUntil = t.clock + 1;
    expect(step(t, { type: 'rest' }, c).player.infection).toBeGreaterThan(30);
  });
});

describe('判定（GDD v0.7 5.1：10面サイコロ＋能力値）', () => {
  it('能力値が1上がると成功率が10%上がる。出目1は必ず失敗で、最大90%', () => {
    expect(chanceAtLeast(5, 11)).toBeCloseTo(0.5);
    expect(chanceAtLeast(6, 11)).toBeCloseTo(0.6);
    expect(chanceAtLeast(20, 11)).toBeCloseTo(0.9);
    expect(chanceAtLeast(0, 11)).toBeCloseTo(0);
  });

  it('装備で能力値が上限10を超えられる', () => {
    const s = inHub();
    s.player.stats.STR = 10;
    expect(s.equipment.weapon?.itemId).toBe('w_sturdy_tool');
    expect(effectiveStat(s, c, 'STR')).toBe(11);
  });
});

describe('経験値とレベル（GDD v0.7 5.4）', () => {
  it('1レベルに必要な経験値は一律100。上限はない', () => {
    const s = inHub();
    const ctx = ctxOf(s);
    gainXp(ctx, 99);
    expect(s.player.level).toBe(1);
    gainXp(ctx, 1);
    expect(s.player.level).toBe(2);
    gainXp(ctx, 500);
    expect(s.player.level).toBe(7);
    expect(s.player.pendingLevelUps).toBe(6);
  });

  it('レベルアップで能力値+1（上限10）か回復を選ぶ', () => {
    let s = inHub();
    s.player.pendingLevelUps = 2;
    s.player.stats.PER = 9;
    s = step(s, { type: 'levelUp', choice: 'PER' }, c);
    expect(s.player.stats.PER).toBe(10);
    expect(() => step(s, { type: 'levelUp', choice: 'PER' }, c)).toThrow();
    s.player.hp = 10;
    s = step(s, { type: 'levelUp', choice: 'hp' }, c);
    expect(s.player.hp).toBe(15);
  });

  it('経験値は戦闘の勝利でだけ入る（逃げても、探索しても入らない）', () => {
    const win = inHub(21);
    win.locationId = 'residential';
    startCombat(ctxOf(win), { enemies: ['EN01'], start: 'normal' });
    win.combat!.enemies[0]!.dead = true;
    win.phase = 'combat';
    const a = step(win, { type: 'combatExecute', actions: [{ action: 'aim' }] }, c);
    expect(a.combat?.over).toBe('win');
    expect(a.player.xp).toBe(5);

    let flee = inHub(21);
    flee.locationId = 'residential';
    startCombat(ctxOf(flee), { enemies: ['EN01'], start: 'normal' });
    flee.player.stats.AGI = 10;
    flee.player.hp = 999;
    flee.player.hpMax = 999;
    flee.phase = 'combat';
    for (let i = 0; i < 30 && !flee.combat?.over; i++) flee = step(flee, { type: 'combatExecute', actions: [{ action: 'flee' }] }, c);
    expect(flee.combat?.over).toBe('fled');
    expect(flee.player.xp).toBe(0);

    let ex = inHub(3);
    ex = step(ex, { type: 'travel', to: 'residential' }, c);
    if (ex.phase === 'area') ex = step(ex, { type: 'explore' }, c);
    expect(ex.player.xp).toBe(0);
  });

  it('クエストはルートで経験値が変わる（A50・B30・C20）。サブ達成だけでは入らない', () => {
    const s = inHub();
    const q = garage(s);
    const ctx = ctxOf(s);
    q.sub = 'active';
    applyEffect(ctx, { type: 'quest', action: 'subComplete' });
    expect(s.player.xp).toBe(0);
    applyEffect(ctx, { type: 'quest', action: 'complete', ending: 'special' });
    expect(s.player.xp).toBe(50);
    const b = inHub();
    garage(b);
    applyEffect(ctxOf(b), { type: 'quest', action: 'complete', ending: 'normal' });
    expect(b.player.xp).toBe(30);
    const d = inHub();
    garage(d);
    applyEffect(ctxOf(d), { type: 'quest', action: 'complete', ending: 'cost' });
    expect(d.player.xp).toBe(20);
  });
});

describe('セーフハウス', () => {
  it('入浴・ニュースは1クエストに1回。絶望値が上がる', () => {
    let s = inHub();
    const d0 = s.despair;
    s = step(s, { type: 'baseAction', action: 'news' }, c);
    expect(s.despair).toBe(d0 + 1);
    expect(canBaseAction(s, c, 'news').ok).toBe(false);
    // 入浴は絶望値+3。上がる前に水を1つくむ（素材袋の上限まで）
    const water = s.materials['water'] ?? 0;
    s = step(s, { type: 'baseAction', action: 'bath' }, c);
    expect(s.despair).toBe(d0 + 4);
    expect(s.materials['water']).toBe(water + 1);
    expect(canBaseAction(s, c, 'bath').ok).toBe(false);
    // クエストを終えると、また使える
    garage(s);
    applyEffect(ctxOf(s), { type: 'quest', action: 'complete', ending: 'normal' });
    expect(canBaseAction(s, c, 'news').ok).toBe(true);
  });

  it('断水すると入浴できない。ニュースのヒントは次に起きる崩壊と一致する', () => {
    const s = inHub();
    const next = s.nextWorldChange!;
    const t = step(s, { type: 'baseAction', action: 'news' }, c);
    expect(t.lastResult?.text).toContain(c.text.safehouse.news.hints[next]!);
    s.worldChanges.push('WC02');
    expect(canBaseAction(s, c, 'bath').reason).toBe('断水で使えない');
  });

  it('バリケードは木材2・釘1を使い、休むときの絶望値が1減る', () => {
    let s = inHub();
    s.materials = { wood: 2, nails: 1 };
    s = step(s, { type: 'baseAction', action: 'barricade' }, c);
    expect(s.base.barricade).toBe(1);
    expect(s.materials['wood']).toBe(0);
    const d0 = s.despair;
    s = step(s, { type: 'rest' }, c);
    expect(s.despair).toBe(d0 + 5);
  });

  it('物置に預けて、取り出せる', () => {
    let s = inHub();
    s.inventory = [{ itemId: 'm_bandage', qty: 1 }];
    const n = s.inventory.length;
    s = step(s, { type: 'deposit', index: 0 }, c);
    expect(s.inventory.length).toBe(n - 1);
    expect(s.base.storage.length).toBe(1);
    s = step(s, { type: 'withdraw', index: 0 }, c);
    expect(s.inventory.length).toBe(n);
  });
});
