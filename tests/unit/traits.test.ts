import { describe, expect, it } from 'vitest';
import { actionAp, traitAccuracy } from '../../src/core/combat';
import { healBonusPercent, infectionTick } from '../../src/core/companions';
import { CONTENT } from '../../src/core/content';
import { applyEffect, repairMod, step, traitOffer, travelCost } from '../../src/core/engine';
import { Rng } from '../../src/core/rng';
import { addAreaNoise, checkMod, type Ctx } from '../../src/core/rules';
import { parseSave, wrapRun } from '../../src/core/save';
import { levelCard } from '../../src/core/story';
import type { RunState } from '../../src/core/types';
import { foundRun } from './fixtures';

const c = CONTENT;

function ctxOf(s: RunState): Ctx {
  return { s, c, rng: Rng.fromState(s.rng), changes: [] };
}

function inHub(seed = 1, ch = 'aoi', set = 'aoi_a'): RunState {
  let s = foundRun(c, ch, set, seed);
  s = step(s, { type: 'begin' }, c);
  s = step(s, { type: 'ackNotice' }, c);
  return s;
}

function levelReady(s: RunState, n = 1): RunState {
  s.player.level += n;
  s.player.pendingLevelUps = n;
  return s;
}

const kind = (id: string): string | undefined => c.levelTraits.find((x) => x.id === id)?.characterId;

describe('レベルアップの演出（GDD C76）', () => {
  it('選ぶ画面の前に1枚。続けて上がったら、1つずつ見せる。Lv5からは同じ文', () => {
    const s = levelReady(inHub(5), 2);
    expect(levelCard(s, c)).toMatchObject({ from: 1, to: 2, text: c.text.levelUp[0]!.text });
    expect(levelCard({ ...s, player: { ...s.player, pendingLevelUps: 1 } }, c)).toMatchObject({ from: 2, to: 3, text: c.text.levelUp[1]!.text });
    expect(levelCard({ ...s, player: { ...s.player, pendingLevelUps: 0 } }, c)).toBeNull();
    expect(levelCard({ ...s, player: { ...s.player, level: 9, pendingLevelUps: 1 } }, c)?.text).toBe(c.text.levelUp.at(-1)!.text);
  });

  it('戦闘やイベントの結果を読んでいるあいだは、出さない', () => {
    const s = levelReady(inHub(5));
    for (const phase of ['combat', 'event', 'notice', 'result'] as const) expect(levelCard({ ...s, phase }, c)).toBeNull();
    expect(levelCard({ ...s, phase: 'area' }, c)).not.toBeNull();
  });
});

describe('レベルアップの特性（P3手直し）', () => {
  it('候補は共通2つ＋キャラ専用1つ。何度見ても同じで、ゲームの乱数を使わない', () => {
    const s = levelReady(inHub(5, 'miho', 'miho_a'));
    const rng = JSON.stringify(s.rng);
    const a = traitOffer(s, c).map((x) => x.id);
    const b = traitOffer(s, c).map((x) => x.id);
    expect(a).toEqual(b);
    expect(a).toHaveLength(3);
    expect(a.filter((id) => !kind(id))).toHaveLength(2);
    expect(a.filter((id) => kind(id) === 'miho')).toHaveLength(1);
    expect(JSON.stringify(s.rng)).toBe(rng);
  });

  it('レベルアップがなければ候補はない', () => {
    expect(traitOffer(inHub(), c)).toEqual([]);
  });

  it('特性を選ぶと身につき、次の候補には出ない。候補にない特性は選べない', () => {
    let s = levelReady(inHub(3), 2);
    const first = traitOffer(s, c)[0]!;
    expect(() => step(s, { type: 'levelUp', choice: 'trait', traitId: 'lt_nanami_triage' }, c)).toThrow();
    s = step(s, { type: 'levelUp', choice: 'trait', traitId: first.id }, c);
    expect(s.player.levelTraits).toEqual([first.id]);
    expect(s.player.pendingLevelUps).toBe(1);
    expect(traitOffer(s, c).map((x) => x.id)).not.toContain(first.id);
  });

  it('専用の特性を取り尽くすと、共通だけが3つ出る', () => {
    const s = levelReady(inHub());
    s.player.levelTraits = c.levelTraits.filter((x) => x.characterId === 'aoi').map((x) => x.id);
    const offer = traitOffer(s, c);
    expect(offer).toHaveLength(3);
    expect(offer.every((x) => !x.characterId)).toBe(true);
  });

  it('［打たれ強さ］は体力の最大値と体力を上げる', () => {
    let s = levelReady(inHub());
    // 候補に［打たれ強さ］が入るシードを探す
    for (let seed = 1; seed < 200 && !traitOffer(s, c).some((x) => x.id === 'lt_tough'); seed++) s = levelReady(inHub(seed));
    expect(traitOffer(s, c).some((x) => x.id === 'lt_tough')).toBe(true);
    const hp = s.player.hp;
    s = step(s, { type: 'levelUp', choice: 'trait', traitId: 'lt_tough' }, c);
    expect(s.player.hpMax).toBe(24);
    expect(s.player.hp).toBe(Math.min(24, hp + 4));
  });

  it('戦闘：［トリアージ］で応急処置が3AP、［工具さばき］はレンチのときだけ命中+1', () => {
    const s = inHub(1, 'nanami', 'nanami_a');
    expect(actionAp(s, c, 'heal')).toBe(5);
    s.player.levelTraits = ['lt_nanami_triage'];
    expect(actionAp(s, c, 'heal')).toBe(3);
    const t = inHub(1, 'takuya', 'takuya_a');
    t.player.levelTraits = ['lt_takuya_tools'];
    expect(t.equipment.weapon?.itemId).toBe('w_wrench');
    expect(traitAccuracy(t, c)).toBe(1);
    t.equipment.weapon = null;
    expect(traitAccuracy(t, c)).toBe(0);
    t.player.levelTraits.push('lt_steady_aim');
    expect(traitAccuracy(t, c)).toBe(1);
  });

  it('移動・修理・判定・治療の補正', () => {
    const s = inHub();
    s.locationId = 'residential';
    const before = travelCost(s, c, 'highway')!.minutes;
    s.player.levelTraits = ['lt_aoi_march'];
    expect(travelCost(s, c, 'highway')!.minutes).toBe(before - 10);
    const t = inHub(1, 'toko', 'toko_a');
    const cha = checkMod(t, c, 'CHA');
    const rep = repairMod(t, c);
    t.player.levelTraits = ['lt_toko_persist'];
    expect(checkMod(t, c, 'CHA')).toBe(cha + 1);
    t.player.levelTraits.push('lt_takuya_engine');
    expect(repairMod(t, c)).toBe(rep + 2);
    const n = inHub(1, 'nanami', 'nanami_a');
    n.player.levelTraits = ['lt_first_aid'];
    expect(healBonusPercent(n, c)).toBe(75);
  });

  it('［忍び足］で気配の増え方が1減る。［経過観察］で感染の進みが毎時+4', () => {
    const s = inHub();
    s.locationId = 'residential';
    s.player.levelTraits = ['lt_soft_steps'];
    addAreaNoise(ctxOf(s), 3);
    expect(s.areaNoise['residential']).toBe(2);
    const n = inHub(1, 'nanami', 'nanami_b');
    n.player.infection = 30;
    n.player.levelTraits = ['lt_nanami_watch'];
    const before = n.clock;
    n.clock += 120;
    infectionTick(ctxOf(n), before);
    expect(n.player.infection).toBe(38);
  });

  it('［打ち解け上手］［肝っ玉］で、仲間と話したときの信頼・恐怖の変化が大きくなる', () => {
    let s = inHub(1, 'miho', 'miho_a');
    s.companions = [];
    applyEffect(ctxOf(s), { type: 'recruit', companionId: 'gen' });
    s.player.levelTraits = ['lt_easygoing', 'lt_miho_guts'];
    const st = s.companions[0]!;
    const trust = st.trust;
    const fear = st.fear;
    s = step(s, { type: 'talk', companionId: 'gen' }, c);
    expect(s.companions[0]!.trust).toBe(Math.min(100, trust + 7));
    expect(s.companions[0]!.fear).toBe(Math.max(0, fear - 7));
  });

  it('P3の途中データは、特性なしとして読み込める', () => {
    const s = inHub();
    const file = JSON.parse(JSON.stringify(wrapRun(s))) as Record<string, unknown>;
    const run = file['run'] as Record<string, unknown>;
    delete (run['player'] as Record<string, unknown>)['levelTraits'];
    run['contentVersion'] = 3;
    const r = parseSave({ ...file, schemaVersion: 3, contentVersion: 3 }, c);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.save.run.player.levelTraits).toEqual([]);
  });

  it('知らない特性のidがあるデータは読み込まない', () => {
    const s = inHub();
    s.player.levelTraits = ['lt_unknown'];
    expect(parseSave(JSON.parse(JSON.stringify(wrapRun(s))), c).ok).toBe(false);
  });
});
