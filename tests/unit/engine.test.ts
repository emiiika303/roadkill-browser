import { describe, expect, it } from 'vitest';
import { canReserve, executeRound, startCombat } from '../../src/core/combat';
import { CONTENT } from '../../src/core/content';
import { applyEffect, availableQuestStages, canBaseAction, findPath, newRun, startEvent, step, travelCost, visibleChoices } from '../../src/core/engine';
import { Rng } from '../../src/core/rng';
import { addCondition, chanceAtLeast, changeDespair, type Ctx, effectiveStat, gainXp, individualKnown, revealStep } from '../../src/core/rules';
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

  it('不意打ち：始まった瞬間に敵が1回攻撃してくる。［配信者の勘］なら防げる', () => {
    const s = inCombat(['EN01'], 'ambush');
    expect(s.combat!.opening).toBe('ambush');
    expect(s.player.hp).toBeLessThan(20);
    const b = newRun(c, 'aoi', 'aoi_b', 9);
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
      e.rage = 4; // 攻撃力3＋激昂4＝7
      const hp = s.player.hp;
      const t = step(s, { type: 'combatExecute', actions: [{ action }] }, c);
      return hp - t.player.hp;
    };
    expect(hit('aim')).toBe(7);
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

describe('クエスト（T06・T17）', () => {
  it('ボス戦を始めると、未達成のサブクエストは消える', () => {
    const s = inHub();
    s.quest.sub = 'active';
    s.quest.subStageId = 's1';
    const ctx = ctxOf(s);
    applyEffect(ctx, { type: 'combat', enemies: ['BOSS_OLDMAN'], start: 'normal' });
    expect(s.quest.sub).toBe('expired');
  });

  it('依頼は拠点から出発する。サブクエストはアクティブなときだけ選べる', () => {
    let s = inHub();
    expect(availableQuestStages(s, c).map((x) => x.id)).toEqual(['g1']);
    s.quest.sub = 'active';
    s.quest.subStageId = 's1';
    expect(availableQuestStages(s, c).map((x) => x.id)).toEqual(['g1', 's1']);
    s.player.hp = 999;
    s.player.hpMax = 999;
    s = step(s, { type: 'questDepart', stageId: 's1' }, c);
    expect(s.locationId).toBe('shopping');
    // 途中で遭遇しても、戦闘のあとで場面が始まる
    if (s.phase === 'combat') {
      s.combat!.over = 'fled';
      s = step(s, { type: 'continue' }, c);
    }
    expect(s.phase).toBe('event');
    expect(s.event?.eventId).toBe('ev_q_garage_s1');
  });

  it('都市マップ：遠くの地点へは、通る区間の数だけ時間と絶望値がかかる。封鎖中の地点へは行けない', () => {
    const s = inHub();
    s.locationId = 'residential';
    expect(travelCost(s, c, 'shopping')?.despair).toBe(1);
    expect(travelCost(s, c, 'hospital')).toBeNull();
    expect(findPath(c, 'residential', 'station')).toBeNull();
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
    if (ex.phase === 'area') ex = step(ex, { type: 'explore', careful: true }, c);
    expect(ex.player.xp).toBe(0);
  });

  it('クエストはルートで経験値が変わる（A50・B30）。サブ達成だけでは入らない', () => {
    const s = inHub();
    const ctx = ctxOf(s);
    s.quest.sub = 'active';
    applyEffect(ctx, { type: 'quest', action: 'subComplete' });
    expect(s.player.xp).toBe(0);
    applyEffect(ctx, { type: 'quest', action: 'complete' });
    expect(s.quest.endingId).toBe('special');
    expect(s.player.xp).toBe(50);
    const b = inHub();
    applyEffect(ctxOf(b), { type: 'quest', action: 'complete' });
    expect(b.quest.endingId).toBe('normal');
    expect(b.player.xp).toBe(30);
  });
});

describe('セーフハウス', () => {
  it('料理・入浴・ニュースは1クエストに1回。絶望値が上がる', () => {
    let s = inHub();
    const d0 = s.despair;
    s = step(s, { type: 'baseAction', action: 'news' }, c);
    expect(s.despair).toBe(d0 + 1);
    expect(canBaseAction(s, c, 'news').ok).toBe(false);
    s = step(s, { type: 'baseAction', action: 'cook' }, c);
    expect(canBaseAction(s, c, 'cook').ok).toBe(false);
    // クエストを終えると、また使える
    const ctx = ctxOf(s);
    applyEffect(ctx, { type: 'quest', action: 'complete' });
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
    expect(s.despair).toBe(d0 + 2);
  });

  it('物置に預けて、取り出せる', () => {
    let s = inHub();
    const n = s.inventory.length;
    s = step(s, { type: 'deposit', index: 0 }, c);
    expect(s.inventory.length).toBe(n - 1);
    expect(s.base.storage.length).toBe(1);
    s = step(s, { type: 'withdraw', index: 0 }, c);
    expect(s.inventory.length).toBe(n);
  });
});
