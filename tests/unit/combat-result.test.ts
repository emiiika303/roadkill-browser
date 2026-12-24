import { describe, expect, it } from 'vitest';
import { combatTurns, startCombat } from '../../src/core/combat';
import { CONTENT } from '../../src/core/content';
import { newRun, step } from '../../src/core/engine';
import { Rng } from '../../src/core/rng';
import type { Ctx } from '../../src/core/rules';
import type { CombatAction, RunState } from '../../src/core/types';
import { chooseMusic, chooseRain } from '../../src/ui/audio/choose';
import { logParts, mergeLoot, resultExtra, resultMain, resultText } from '../../src/ui/combatLog';

const c = CONTENT;

function fight(enemies: string[], seed = 3): RunState {
  let s = newRun(c, 'aoi', 'aoi_b', seed);
  s = step(s, { type: 'begin' }, c);
  s = step(s, { type: 'ackNotice' }, c);
  s.locationId = 'residential';
  s.companions = [];
  const ctx: Ctx = { s, c, rng: Rng.fromState(s.rng), changes: [] };
  startCombat(ctx, { enemies, start: 'first' });
  s.rng = ctx.rng.toState();
  s.phase = 'combat';
  return s;
}
const round = (s: RunState, actions: CombatAction[]): RunState => step(s, { type: 'combatExecute', actions }, c);
const first = (s: RunState): number => s.combat!.enemies.find((e) => !e.dead)!.uid;

/** 決着がつくまで殴る（敵は動かない・自分は倒れない） */
function beat(s0: RunState, max = 40): RunState {
  let s = s0;
  for (let i = 0; i < max && s.phase === 'combat' && !s.combat!.over; i++) {
    for (const e of s.combat!.enemies) if (!e.dead) Object.assign(e, { hp: 1, stun: 3, intent: 'stunned' });
    s.combat!.noise = 0;
    s = round(s, [{ action: 'attack', target: first(s) }]);
  }
  return s;
}

describe('ターンの記録', () => {
  it('ターンごとに残り、始まりから順に読み返せる', () => {
    let s = fight(['BOSS_MANAGER']);
    const opening = s.combat!.roundLog;
    expect(combatTurns(s.combat!)).toEqual([{ round: 0, lines: opening }]);
    for (let i = 0; i < 3; i++) {
      s.combat!.enemies[0]!.stun = 3;
      s = round(s, [{ action: 'guard' }]);
    }
    const turns = combatTurns(s.combat!);
    expect(turns.map((t) => t.round)).toEqual([0, 1, 2, 3]);
    expect(turns[0]!.lines).toEqual(opening);
    expect(turns[3]!.lines).toBe(s.combat!.roundLog);
  });

  it('決着がついたターンも、そのターンの番号で残る（逃げたときも）', () => {
    const won = beat(fight(['EN01'])).combat!;
    expect(won.over).toBe('win');
    expect(combatTurns(won).map((t) => t.round)).toEqual(Array.from({ length: won.round + 1 }, (_, i) => i));
    for (let seed = 1; seed < 30; seed++) {
      const f = fight(['EN01'], seed);
      const s = round(f, [{ action: 'flee' }]);
      if (s.combat?.over !== 'fled') continue;
      expect(combatTurns(s.combat).map((t) => t.round)).toEqual([0, 1]);
      expect(s.combat.result).toMatchObject({ end: 'fled', turns: 1, despair: [f.despair, s.despair], xp: 0 });
      return;
    }
    throw new Error('逃げられなかった');
  });

  it('前の版のセーブ（記録なし）の途中の戦闘でも、結果まで進める', () => {
    const s = fight(['EN01']);
    delete s.combat!.before;
    delete s.combat!.history;
    const r = beat(s).combat!.result!;
    expect(r.end).toBe('felled');
    expect(r.hp[0]).toBe(r.hp[1]);
  });
});

describe('戦闘の結果', () => {
  it('倒した敵と、始まりからの増減・拾った物が入る', () => {
    const s0 = fight(['EN01']);
    const won = beat(s0);
    const r = won.combat!.result!;
    expect(r).toMatchObject({ end: 'felled', enemyId: 'EN01', others: 0, hp: [s0.player.hp, won.player.hp], despair: [s0.despair, won.despair] });
    expect(r.xp).toBe(won.player.xp - s0.player.xp);
    expect(r.xp).toBeGreaterThan(0);
    expect(r.turns).toBe(won.combat!.round);
    expect(step(won, { type: 'continue' }, c).combat).toBeNull();
  });

  it('何体もいれば最後に倒した敵、主がいれば主の名前を出す', () => {
    const two = beat(fight(['EN01', 'EN03'])).combat!;
    const lastUid = two.felled!.at(-1);
    expect(two.result).toMatchObject({ enemyId: two.enemies.find((e) => e.uid === lastUid)!.enemyId, others: 1 });
    // 主を先に倒しても、見出しは主
    const boss = beat(fight(['BOSS_MANAGER', 'EN01'])).combat!;
    expect(boss.felled![0]).toBe(1);
    expect(boss.result).toMatchObject({ end: 'felled', enemyId: 'BOSS_MANAGER', others: 1 });
  });

  it('応えて去った・人間が引き下がったときは「倒した」にしない', () => {
    const bus = fight(['EN10']);
    const e = bus.combat!.enemies[0]!;
    const left = round(bus, [{ action: 'answer', target: e.uid, sequence: e.answer }]).combat!;
    expect(left.over).toBe('win');
    expect(left.result!.end).toBe('left');
    expect(resultText(left.result!, c, '葵').title).toBe('終着なき運転手は去っていった');
    expect(resultText(left.result!, c, '葵').text).toMatch(/^運転手の足音/);
    for (let seed = 1; seed < 60; seed++) {
      let s = fight(['HU03'], seed);
      for (let i = 0; i < 6 && s.phase === 'combat' && !s.combat!.over; i++) {
        s.combat!.enemies[0]!.hp = 2;
        s.player.stats.CHA = 10;
        s = round(s, [{ action: 'talk', target: 1 }]);
      }
      if (s.combat?.over !== 'win') continue;
      expect(s.combat.result!.end).toBe('human');
      expect(resultText(s.combat.result!, c, '葵').title).toBe('怯えた生存者は引き下がった');
      return;
    }
    throw new Error('退かせられなかった');
  });

  it('新しい状態・感染・壊れた武器だけを出す', () => {
    const s = fight(['EN01']);
    s.equipment.weapon = { itemId: 'w_machete', qty: 1, durability: 1 };
    s.combat!.before!.weapon = 'w_machete';
    s.player.conditions.push({ id: 'leg_cut', rests: 0 });
    s.player.infection = 30;
    const r = beat(s).combat!.result!;
    expect(r).toMatchObject({ conditions: ['leg_cut'], broken: ['w_machete'] });
    const labels = resultExtra(r, c).map((x) => x.label);
    expect(labels).toEqual(expect.arrayContaining(['状態異常', '感染', '壊れた']));
    const plain = beat(fight(['EN01'])).combat!.result!;
    expect(resultExtra(plain, c).map((x) => x.label)).not.toContain('状態異常');
    expect(resultMain(plain).map((x) => x.label)).toEqual(['ターン', '体力', '精神', '絶望']);
  });

  it('拾った物は、同じ物をまとめて出す', () => {
    expect(mergeLoot(['金属片 +1', '布 +1', '金属片 +2', '持ち物がいっぱいだった'])).toEqual(['金属片 +3', '布 +1', '持ち物がいっぱいだった']);
  });

  it('どの敵にも倒れたときの描写がある', () => {
    for (const e of c.enemies) expect(resultText({ ...beat(fight(['EN01'])).combat!.result!, enemyId: e.id }, c, '葵').text).toBe(e.fallText);
  });

  it('結果の画面では曲と心音が止まり、長雨の回の雨音だけが残る', () => {
    const s = beat(fight(['EN01']));
    s.player.hp = 1;
    expect(chooseMusic(s, c, 'residential')).toMatchObject({ id: null, heartbeat: 0 });
    s.calamityId = 'CA01';
    expect(chooseRain(s, 'residential')).toBe('outdoor');
  });
});

describe('ログの色分け', () => {
  it('受けたダメージと与えたダメージだけに印をつけ、文は変えない', () => {
    const lines = ['攻撃が帰宅者に当たった。（5ダメージ）', '（体力−3、精神力−1）', '包帯を使った。（体力+4）', '身構えた。'];
    for (const l of lines) expect(logParts(l).map((p) => p.text).join('')).toBe(l);
    expect(lines.map((l) => logParts(l).filter((p) => p.tone).map((p) => `${p.tone}:${p.text}`))).toEqual([['dealt:5ダメージ'], ['hurt:体力−3', 'hurt:精神力−1'], [], []]);
  });
});

describe('二つ名', () => {
  it('感染者にはあり、呼ぶ者（元の仲間）と人間の敵にはない', () => {
    for (const e of c.enemies) expect(!!e.epithet, e.id).toBe(!e.id.startsWith('EN15_') && !e.human);
  });
});
