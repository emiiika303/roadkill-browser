import { describe, expect, it } from 'vitest';
import { executeRound, startCombat, useItemEffect } from '../../src/core/combat';
import { BITTEN_LEAVE_MINUTES, FEAR_WARN, nextTalkLine, presentCompanions } from '../../src/core/companions';
import { applyEffect, escapeEndings, knownFragments, startEvent, step, travelCost, visibleChoices } from '../../src/core/engine';
import { carryOf, emptyMeta, isUnlocked, mergeRun, parseMeta } from '../../src/core/meta';
import { Rng } from '../../src/core/rng';
import { addTime, checkMod, type Ctx } from '../../src/core/rules';
import { parseSave, wrapRun } from '../../src/core/save';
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

function withCompanion(s: RunState, id: string): RunState {
  applyEffect(ctxOf(s), { type: 'recruit', companionId: id });
  return s;
}

/** 知らせを全部読み進める */
function ackAll(s: RunState): RunState {
  let x = s;
  while (x.phase === 'notice') x = step(x, { type: 'ackNotice' }, c);
  return x;
}

describe('仲間（GDD 12章）', () => {
  it('加わると同行し、同行は車の席の数（ハッチバック2人）まで', () => {
    const s = inHub();
    withCompanion(s, 'sayuri');
    withCompanion(s, 'gen');
    withCompanion(s, 'chizuru');
    expect(presentCompanions(s).map((x) => x.id)).toEqual(['sayuri', 'gen']);
    // 同じ仲間は二度加わらない
    withCompanion(s, 'sayuri');
    expect(s.companions).toHaveLength(2);
  });

  it('加入イベントは、もう会った仲間なら出ない。席がなければ誘う選択肢が出ない', () => {
    const s = inHub();
    s.locationId = 'hospital';
    s.phase = 'area';
    startEvent(ctxOf(s), c.events.find((e) => e.id === 'ev_comp_sayuri')!);
    expect(visibleChoices(s, c).map((x) => x.id)).toContain('invite');
    s.event = null;
    withCompanion(s, 'gen');
    withCompanion(s, 'chizuru');
    startEvent(ctxOf(s), c.events.find((e) => e.id === 'ev_comp_sayuri')!);
    expect(visibleChoices(s, c).map((x) => x.id)).toEqual(['leave']);
  });

  it('「仲間と話す」は時間がかからず、1依頼に1回だけ信頼が上がる。2回目は短い一言', () => {
    let s = withCompanion(inHub(), 'gen');
    const clock = s.clock;
    const trust = s.companions[0]!.trust;
    s = step(s, { type: 'talk', companionId: 'gen' }, c);
    expect(s.clock).toBe(clock);
    expect(s.companions[0]!.trust).toBe(trust + 5);
    expect(s.lastResult?.text).toContain('四十年');
    s = step(s, { type: 'talk', companionId: 'gen' }, c);
    expect(s.companions[0]!.trust).toBe(trust + 5);
    expect(c.companions.find((x) => x.id === 'gen')!.short.some((l) => s.lastResult?.text.includes(l))).toBe(true);
  });

  it('同じ台詞は繰り返さず、状況に合う台詞が優先される', () => {
    const s = withCompanion(inHub(), 'sayuri');
    const st = s.companions[0]!;
    st.spoken.push('first');
    s.player.infection = 40;
    expect(nextTalkLine(s, c, st)?.id).toBe('bite');
    st.spoken.push('bite');
    // 信頼が足りない台詞は出ない
    expect(nextTalkLine(s, c, st)?.id).not.toBe('ward');
    st.trust = 60;
    expect(nextTalkLine(s, c, st)?.id).toBe('ward');
  });

  it('記者［聞き込み］は、話したときの信頼がさらに3上がる', () => {
    let s = withCompanion(inHub(1, 'toko', 'toko_b'), 'chizuru');
    const trust = s.companions[0]!.trust;
    s = step(s, { type: 'talk', companionId: 'chizuru' }, c);
    expect(s.companions[0]!.trust).toBe(trust + 8);
  });

  it('恐怖が高いと、拠点で必ず「去る前の気配」の知らせが出る。次の依頼の終わりにまだ高ければ去る', () => {
    let s = withCompanion(inHub(), 'chizuru');
    s.companions[0]!.fear = FEAR_WARN + 5;
    s = step(s, { type: 'talk', companionId: 'chizuru' }, c); // 話すと恐怖−5（まだ70以上）
    expect(s.phase).toBe('notice');
    expect(s.notices[0]?.title).toContain('千鶴');
    s = ackAll(s);
    expect(s.companions[0]!.warned).toBe(true);
    // 依頼を終える（崩壊で恐怖が上がり、去る）
    s.currentQuestId = 'q_garage';
    s.phase = 'event';
    startEvent(ctxOf(s), c.events.find((e) => e.id === 'ev_q_garage_a3')!);
    applyEffect(ctxOf(s), { type: 'quest', action: 'complete', ending: 'normal' });
    expect(s.companions[0]!.status).toBe('left');
    expect(s.notices.some((n) => n.title.includes('去った'))).toBe(true);
  });

  it('噛まれた仲間は、数時間後に別れの会話を残して去り、「呼ぶ者」の応え方が分かる', () => {
    let s = withCompanion(inHub(), 'gen');
    applyEffect(ctxOf(s), { type: 'companionBitten' });
    expect(s.companions[0]!.status).toBe('bitten');
    s = step(s, { type: 'rest' }, c);
    s = ackAll(s);
    if (s.phase === 'combat') return; // まれに襲撃が来る
    s = step(s, { type: 'rest' }, c);
    expect(s.companions[0]!.status).toBe('lost');
    expect(s.decoded).toContain('EN15_GEN');
    expect(BITTEN_LEAVE_MINUTES).toBeLessThanOrEqual(240);
  });

  it('呼ぶ者を倒すと遺品が手に入り、二度と現れない', () => {
    const s = withCompanion(inHub(), 'chizuru');
    s.companions[0]!.status = 'lost';
    const ctx = ctxOf(s);
    startCombat(ctx, { enemies: ['EN15_CHIZURU'], start: 'first' });
    s.phase = 'combat';
    s.combat!.enemies[0]!.hp = 1;
    s.player.stats.PER = 10;
    let x = s;
    for (let i = 0; i < 10 && x.combat && !x.combat.over; i++) x = step(x, { type: 'combatExecute', actions: [{ action: 'attack', target: 1 }] }, c);
    if (x.combat?.over !== 'win') return;
    expect(x.inventory.some((e) => e.itemId === 'w_kitchen_knife') || x.equipment.weapon?.itemId === 'w_kitchen_knife').toBe(true);
    expect(x.companions[0]!.callerDone).toBe(true);
  });

  it('呼ぶ者の台詞は、操作キャラの名前を呼ぶ', () => {
    const s = withCompanion(inHub(1, 'miho', 'miho_a'), 'sayuri');
    startCombat(ctxOf(s), { enemies: ['EN15_SAYURI'], start: 'normal' });
    expect(s.combat!.roundLog.join('\n')).toContain('美穂サァンン');
  });

  it('源さんがいると、移動の絶望値は2回に1回。信頼が高いと裏道で時間も短い', () => {
    let s = withCompanion(inHub(), 'gen');
    expect(travelCost(s, c, 'residential')?.despair).toBe(0);
    s = step(s, { type: 'travel', to: 'residential' }, c);
    s = ackAll(s);
    if (s.phase !== 'area') return;
    expect(travelCost(s, c, 'base')?.despair).toBe(1);
    const before = travelCost(s, c, 'hospital')!.minutes;
    s.companions[0]!.trust = 60;
    expect(travelCost(s, c, 'hospital')!.minutes).toBe(before - 10);
  });

  it('小百合がいると治療の効果が上がり、千鶴がいると料理の回復が2倍（栄養ドリンクは変わらない）', () => {
    const s = inHub();
    s.player.hp = 5;
    useItemEffect(ctxOf(s), 'm_bandage');
    const solo = s.player.hp - 5;
    const t = withCompanion(inHub(), 'sayuri');
    t.player.hp = 5;
    useItemEffect(ctxOf(t), 'm_bandage');
    expect(t.player.hp - 5).toBe(Math.floor(solo * 1.5));
    const u = withCompanion(inHub(), 'chizuru');
    u.player.hp = 5;
    u.player.mind = 5;
    useItemEffect(ctxOf(u), 'c_hot_meal');
    expect([u.player.hp, u.player.mind]).toEqual([11, 15]);
    useItemEffect(ctxOf(u), 'c_drink');
    expect(u.player.mind).toBe(17);
  });

  it('美穂［母の強さ］は、仲間がいるときだけ精神力の減少が減る', () => {
    const s = inHub(1, 'miho', 'miho_b');
    s.companions = [];
    s.player.mind = 10;
    applyEffect(ctxOf(s), { type: 'mind', value: -2 });
    expect(s.player.mind).toBe(8);
    withCompanion(s, 'gen');
    applyEffect(ctxOf(s), { type: 'mind', value: -2 });
    expect(s.player.mind).toBe(7);
  });
});

describe('感染度（GDD 6.3）', () => {
  it('感染すると30から始まり、1時間ごとに+5。100で発症（ED07）', () => {
    const s = inHub();
    const ctx = ctxOf(s);
    applyEffect(ctx, { type: 'infect', chance: 1 });
    expect(s.player.infection).toBe(30);
    let x = s;
    for (const action of ['bath', 'news'] as const) x = ackAll(step(x, { type: 'baseAction', action }, c)); // 合わせて1時間
    expect(x.player.infection).toBe(35);
    x.player.infection = 95;
    x.player.infectionBank = 0;
    if (x.phase !== 'hub') return;
    // 抑制薬が切れるころに休み始めて、眠っているあいだに発症する
    x.player.suppressedUntil = x.clock + 1;
    x = step(x, { type: 'rest' }, c);
    expect(x.phase).toBe('result');
    expect(x.outcome?.endingId).toBe('ED07');
  });

  it('発熱（60〜）で判定−1、末期（80〜）で−2', () => {
    const s = inHub();
    const base = checkMod(s, c, 'STR');
    s.player.infection = 65;
    expect(checkMod(s, c, 'STR')).toBe(base - 1);
    s.player.infection = 85;
    expect(checkMod(s, c, 'STR')).toBe(base - 2);
  });

  it('抑制薬で6時間止まる。感染していなければ使えない', () => {
    let s = inHub();
    applyEffect(ctxOf(s), { type: 'item', itemId: 'm_suppressant', qty: 1 });
    const idx = s.inventory.findIndex((e) => e.itemId === 'm_suppressant');
    expect(() => step(s, { type: 'useItem', index: idx }, c)).toThrow();
    s.player.infection = 30;
    s = step(s, { type: 'useItem', index: idx }, c);
    const ctx = ctxOf(s);
    addTime(ctx, 300);
    expect(s.player.infection).toBe(30);
  });

  it('小百合（信頼40以上）がいると、感染を1回だけ防ぐ', () => {
    const s = withCompanion(inHub(), 'sayuri');
    s.companions[0]!.trust = 50;
    applyEffect(ctxOf(s), { type: 'infect', chance: 1 });
    expect(s.player.infection).toBeNull();
    applyEffect(ctxOf(s), { type: 'infect', chance: 1 });
    expect(s.player.infection).toBe(30);
  });

  it('七海［処置の手順］は、1回だけ知力の判定で防げる', () => {
    let blocked = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const s = inHub(seed, 'nanami', 'nanami_a');
      applyEffect(ctxOf(s), { type: 'infect', chance: 1 });
      if (s.player.infection === null) blocked++;
      expect(s.player.biteCareUsed).toBe(true);
      applyEffect(ctxOf(s), { type: 'infect', chance: 1 });
      expect(s.player.infection).toBe(30);
    }
    expect(blocked).toBeGreaterThan(10);
  });

  it('戦闘の噛みつきで感染することがある（予兆に「感染のおそれ」と出る）', () => {
    let infected = 0;
    for (let seed = 1; seed <= 300 && infected === 0; seed++) {
      const s = inHub(seed);
      const ctx = ctxOf(s);
      startCombat(ctx, { enemies: ['EN04', 'EN04'], start: 'normal' });
      s.phase = 'combat';
      s.player.hp = 99;
      s.player.hpMax = 99;
      s.rng = ctx.rng.toState();
      let x = s;
      for (let i = 0; i < 8 && x.combat && !x.combat.over; i++)
        x = step(x, { type: 'combatExecute', actions: [{ action: x.combat.restrained ? 'shake' : 'aim' }] }, c);
      if (x.player.infection !== null) infected++;
    }
    expect(infected).toBeGreaterThan(0);
  });

  it('感染したまま脱出すると「残響を連れて」（ED04）', () => {
    const s = inHub();
    s.player.infection = 50;
    expect(escapeEndings(s, c)[0]).toBe('ED04');
  });
});

describe('結末の優先順位（GDD 14.3）', () => {
  it('同乗枠いっぱいならED02、1人ならED01、なしならED03', () => {
    const s = inHub();
    expect(escapeEndings(s, c)[0]).toBe('ED03');
    withCompanion(s, 'gen');
    expect(escapeEndings(s, c)[0]).toBe('ED01');
    withCompanion(s, 'chizuru');
    expect(escapeEndings(s, c)[0]).toBe('ED02');
  });

  it('真相の断片が前のランと合わせて5つなら、記録者（ED05）が最優先', () => {
    const s = foundRun(c, 'aoi', 'aoi_a', 3, { fragments: ['tf_delirium', 'tf_voicemail', 'tf_order'], decoded: [] });
    applyEffect(ctxOf(s), { type: 'fragment', id: 'tf_report' });
    expect(knownFragments(s)).toHaveLength(4);
    expect(escapeEndings(s, c)[0]).not.toBe('ED05');
    applyEffect(ctxOf(s), { type: 'fragment', id: 'tf_diary' });
    s.player.infection = 40;
    expect(escapeEndings(s, c).slice(0, 2)).toEqual(['ED05', 'ED04']);
  });
});

describe('周回の記録（GDD 14.2）と解放（GDD 14.1）', () => {
  it('図鑑で正体の分かったエコーズは、次のランで最初から解読済み', () => {
    const s = foundRun(c, 'aoi', 'aoi_a', 5, { fragments: [], decoded: ['EN01', 'no_such_enemy'] });
    expect(s.decoded).toContain('EN01');
    expect(s.carry.decoded).toEqual(['EN01']);
  });

  it('もう知っている断片のイベントは出ない', () => {
    const known = c.fragments.map((f) => f.id);
    let s = foundRun(c, 'toko', 'toko_a', 9, { fragments: known, decoded: [] });
    s = step(s, { type: 'begin' }, c);
    s = step(s, { type: 'ackNotice' }, c);
    s.locationId = 'hospital';
    s.phase = 'area';
    for (let i = 0; i < 30; i++) {
      s = step(s, { type: 'explore' }, c);
      expect(s.event?.eventId ?? '').not.toBe('ev_tf_records');
      s.event = null;
      s.combat = null;
      s.notices = [];
      s.phase = 'area';
      s.despair = 10;
      s.player.hp = 20;
    }
  });

  it('断片3つで記者が解放される。記録は何度まとめても二重に数えない', () => {
    let meta = emptyMeta();
    const toko = c.characters.find((x) => x.id === 'toko')!;
    expect(isUnlocked(meta, toko)).toBe(false);
    const s = inHub();
    s.fragments = ['tf_delirium', 'tf_voicemail'];
    let r = mergeRun(meta, s, c);
    expect(r.newlyUnlocked).toEqual([]);
    meta = r.meta;
    s.fragments.push('tf_order');
    s.phase = 'result';
    s.outcome = { kind: 'defeat', endingId: 'ED08' };
    r = mergeRun(meta, s, c);
    expect(r.newlyUnlocked).toEqual(['toko']);
    meta = r.meta;
    expect(isUnlocked(meta, toko)).toBe(true);
    expect(meta.runs).toBe(1);
    meta = mergeRun(meta, s, c).meta;
    expect(meta.runs).toBe(1);
    expect(meta.endings).toEqual(['ED08']);
    expect(carryOf(meta).fragments).toHaveLength(3);
  });

  it('壊れた記録や知らないidは捨てて読む', () => {
    expect(parseMeta(null, c)).toEqual(emptyMeta());
    const m = parseMeta({ ...emptyMeta(), decoded: ['EN01', 'zzz', 3], fragments: ['tf_order', 'tf_order'], runs: -4 }, c);
    expect(m.decoded).toEqual(['EN01']);
    expect(m.fragments).toEqual(['tf_order']);
    expect(m.runs).toBe(0);
  });
});

describe('保存（P2からの引き継ぎ）', () => {
  it('P2の途中データは、仲間・感染のない状態として読み込める', () => {
    const s = inHub();
    const file = JSON.parse(JSON.stringify(wrapRun(s))) as Record<string, unknown>;
    const run = file['run'] as Record<string, unknown>;
    const player = run['player'] as Record<string, unknown>;
    for (const k of ['companions', 'fragments', 'carry', 'seenEnemies']) delete run[k];
    for (const k of ['infection', 'infectionBank', 'suppressedUntil', 'biteCareUsed', 'levelTraits']) delete player[k];
    run['contentVersion'] = 2;
    const old = { ...file, schemaVersion: 2, contentVersion: 2 };
    const r = parseSave(old, c);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.save.run.companions).toEqual([]);
    expect(r.save.run.player.infection).toBeNull();
    const next = step(r.save.run, { type: 'rest' }, c);
    expect(next.clock).toBeGreaterThan(s.clock);
  });
});

describe('決定性', () => {
  it('同じシード・同じ操作なら、仲間・感染を含めて同じ結果', () => {
    const run = (): RunState => {
      let s = withCompanion(inHub(77), 'sayuri');
      s = step(s, { type: 'talk', companionId: 'sayuri' }, c);
      s = step(s, { type: 'travel', to: 'hospital' }, c);
      for (let i = 0; i < 5 && s.phase === 'area'; i++) s = step(s, { type: 'explore' }, c);
      return s;
    };
    expect(run()).toEqual(run());
  });

  it('戦闘のラウンド処理は、仲間がいても例外を出さない', () => {
    const s = withCompanion(inHub(4), 'gen');
    startCombat(ctxOf(s), { enemies: ['EN01'], start: 'normal' });
    s.phase = 'combat';
    expect(() => executeRound(ctxOf(s), [{ action: 'attack', target: 1 }])).not.toThrow();
  });
});
