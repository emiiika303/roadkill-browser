import { describe, expect, it } from 'vitest';
import { BALANCE, biteCount, bossGuarded, intentLabel, spawnEnemy, startCombat, weaponRange } from '../../src/core/combat';
import { byId, CONTENT } from '../../src/core/content';
import { applyEffect, bossHint, newRun, repairMod, step } from '../../src/core/engine';
import { Rng } from '../../src/core/rng';
import { checkMod, effectiveStat, encounterChance, shaken, type Ctx } from '../../src/core/rules';
import type { CombatAction, RunState } from '../../src/core/types';
import { signLine } from '../../src/core/narrate';
import { planRound } from '../../src/devtools/sim';

// 難しさの見直し（V1.0計画の段階1、組C2、試遊2回目の感想の3章）
const c = CONTENT;
const BOSSES = c.enemies.filter((e) => e.isBoss);

function fight(enemies: string[], seed = 1, o: { ch?: string; set?: string; weapon?: string | null; hint?: boolean } = {}): RunState {
  const s = newRun(c, o.ch ?? 'aoi', o.set ?? 'aoi_b', seed);
  s.locationId = 'residential';
  s.companions = [];
  if (o.weapon !== undefined) s.equipment.weapon = o.weapon ? { itemId: o.weapon, qty: 1, durability: 99 } : null;
  const ctx: Ctx = { s, c, rng: new Rng(seed), changes: [] };
  startCombat(ctx, { enemies, start: 'normal', ...(o.hint ? { hint: true } : {}) });
  s.rng = ctx.rng.toState();
  s.phase = 'combat';
  return s;
}
const act = (s: RunState, actions: CombatAction[]): RunState => step(s, { type: 'combatExecute', actions }, c);

describe('主の守り', () => {
  it('動いている主に、1回の攻撃で通るダメージは武器の重さで決まる。止まっていれば、ふつうに通る', () => {
    for (const [weapon, cap] of [['w_wrench', 3], ['w_crowbar', 4], ['w_fire_axe', 5]] as const) {
      let open = 0;
      for (let seed = 1; seed <= 60; seed++) {
        const s = fight(['BOSS_MANAGER'], seed, { weapon });
        const e = s.combat!.enemies[0]!;
        e.hp = 999;
        e.intent = 'bite';
        expect(bossGuarded(c, e)).toBe(true);
        const hit = 999 - act(s, [{ action: 'attack', target: e.uid }]).combat!.enemies[0]!.hp;
        expect(hit).toBeLessThanOrEqual(cap);
        e.intent = 'stunned';
        e.stun = 2;
        open = Math.max(open, 999 - act(s, [{ action: 'attack', target: e.uid }]).combat!.enemies[0]!.hp);
      }
      expect(open).toBeGreaterThan(cap);
    }
  });

  it('人間の主と、ふつうの敵には付かない', () => {
    for (const id of ['BOSS_HU_LEADER', 'EN01', 'EN12']) expect(bossGuarded(c, { ...fight([id]).combat!.enemies[0]!, intent: 'bite' })).toBe(false);
  });

  it('どのキャラ・どの武器でも、どの主にも勝てる（道具なし・体力は満タン）', () => {
    const weapons = [null, ...c.items.filter((i) => i.category === 'weapon').map((i) => i.id)];
    for (const ch of c.characters) {
      for (const boss of BOSSES) {
        for (const weapon of weapons) {
          let won = false;
          for (let seed = 1; seed <= 60 && !won; seed++) {
            let s = fight([boss.id], seed, { ch: ch.id, set: ch.traitSets[0].id, weapon });
            s.inventory = [];
            const rng = new Rng(seed);
            for (let i = 0; i < 80 && s.phase === 'combat' && !s.combat!.over; i++) s = act(s, planRound(s, c, rng));
            won = s.combat?.over === 'win';
          }
          expect(won, `${ch.name} ${weapon ?? '素手'} → ${boss.name}`).toBe(true);
        }
      }
    }
  }, 60000);
});

describe('寄り道の手がかり', () => {
  it('手がかりがあると、主の1手目が分かった状態で始まる。ふつうの敵には付かない', () => {
    const s = fight(['BOSS_MANAGER', 'EN01'], 1, { hint: true });
    expect(s.combat!.enemies.map((e) => e.known)).toEqual([1, 0]);
    expect(s.combat!.roundLog.some((x) => x.includes('手がかり'))).toBe(true);
    expect(fight(['BOSS_MANAGER']).combat!.enemies[0]!.known).toBe(0);
  });

  it('寄り道を果たすか、謎の決め手をつかむと、手がかりになる', () => {
    const s = newRun(c, 'aoi', 'aoi_a', 1);
    expect(bossHint(s)).toBe(false);
    const q = s.quests[0]!;
    s.currentQuestId = q.questId;
    expect(bossHint(s)).toBe(false);
    expect(bossHint({ ...s, quests: [{ ...q, sub: 'done' }] })).toBe(true);
    expect(bossHint({ ...s, flags: { [`clue:${q.questId}!`]: true } })).toBe(true);
  });
});

describe('大きな一撃と、主の動き', () => {
  it('前ぶれのあとの噛みつきは1.5倍。構えると半分になる', () => {
    const lost = (heavy: boolean, actions: CombatAction[]): number => {
      const s = fight(['BOSS_BUS'], 3);
      const e = s.combat!.enemies[0]!;
      s.player.hp = 20;
      s.equipment.armor = null;
      e.intent = 'bite';
      if (heavy) e.heavy = true;
      else delete e.heavy;
      return 20 - act(s, actions).player.hp;
    };
    const p = byId(c.enemies, 'BOSS_BUS').power;
    expect(lost(false, [])).toBe(p);
    expect(lost(true, [])).toBe(Math.floor(p * BALANCE.heavy));
    expect(lost(true, [{ action: 'guard' }])).toBe(Math.floor(Math.floor(p * BALANCE.heavy) / 2));
  });

  it('予兆に「大きな噛みつき」と出る。群れと2回噛む主には出ない', () => {
    let seen = 0;
    for (let seed = 1; seed <= 80; seed++) {
      const e = fight(['EN01'], seed).combat!.enemies[0]!;
      if (e.heavy) {
        seen++;
        expect(intentLabel(c, e).action).toBe('大きな噛みつき');
      }
      for (const id of ['EN13', 'BOSS_FOREMAN']) expect(fight([id], seed).combat!.enemies[0]!.heavy).toBeUndefined();
    }
    expect(seen).toBeGreaterThan(3);
  });

  it('工場長は2回、終電を待つ人々は騒音で、給油の群れは時間で、噛みつきが増える', () => {
    const count = (id: string, set: (s: RunState) => void): number => {
      const s = fight([id]);
      set(s);
      return biteCount(c, s.combat!, s.combat!.enemies[0]!);
    };
    expect(count('BOSS_FOREMAN', () => undefined)).toBe(2);
    const quiet = count('BOSS_PLATFORM', (s) => void (s.combat!.noise = 0));
    expect(count('BOSS_PLATFORM', (s) => void (s.combat!.noise = 6))).toBe(quiet + 2);
    const first = count('BOSS_SWARM_HALF', () => undefined);
    expect(count('BOSS_SWARM_HALF', (s) => void (s.combat!.round = 5))).toBe(first + 2);
    expect(count('BOSS_SWARM_HALF', (s) => { s.combat!.round = 9; s.combat!.enemies[0]!.hp = 5; })).toBeLessThanOrEqual(first);
  });

  it('院長は、3ターンごとに体力が戻る。止まっていれば戻らない', () => {
    const after = (stun: number): number => {
      const s = fight(['BOSS_DIRECTOR']);
      const e = s.combat!.enemies[0]!;
      s.combat!.round = 3;
      e.hp = 10;
      e.stun = stun;
      e.intent = stun ? 'stunned' : 'bite';
      return act(s, []).combat!.enemies[0]!.hp;
    };
    expect(after(0)).toBe(10 + BALANCE.mend);
    expect(after(2)).toBe(10);
  });
});

describe('精神力と遭遇', () => {
  it('精神力10以下で判定−1、5以下で−2', () => {
    const s = newRun(c, 'aoi', 'aoi_a', 1);
    const base = checkMod(s, c, 'STR');
    for (const [mind, n] of [[11, 0], [10, 1], [6, 1], [5, 2], [1, 2]] as const) {
      s.player.mind = mind;
      expect(shaken(s)).toBe(n);
      expect(checkMod(s, c, 'STR')).toBe(base - n);
    }
  });

  it('敵に会う確率は、危険度・気配・絶望値で決まり、70%まで', () => {
    const s = newRun(c, 'aoi', 'aoi_a', 1);
    s.despair = 0;
    const risk = byId(c.locations, 'shopping').risk;
    expect(encounterChance(s, c, 'shopping', 'explore')).toBeCloseTo(risk * 0.1);
    s.areaNoise['shopping'] = 3;
    expect(encounterChance(s, c, 'shopping', 'explore')).toBeCloseTo(risk * 0.1 + 0.18);
    s.areaNoise['shopping'] = 10;
    s.despair = 99;
    expect(encounterChance(s, c, 'shopping', 'explore')).toBe(0.7);
  });

  it('美穂は、最初から千鶴がいて、軽い包丁を持っている。加入イベントはもう出ない', () => {
    for (const set of ['miho_a', 'miho_b']) {
      const s = newRun(c, 'miho', set, 5);
      expect(s.companions.map((x) => x.id)).toEqual(['chizuru']);
      expect(weaponRange(s, c, false)).toEqual([2, 8]);
      applyEffect({ s, c, rng: new Rng(1), changes: [] }, { type: 'recruit', companionId: 'chizuru' });
      expect(s.companions).toHaveLength(1);
    }
  });

  it('前の版のセーブの戦闘（heavy がない敵）も、そのまま続けられる', () => {
    const s = fight(['BOSS_MANAGER'], 2);
    for (const e of s.combat!.enemies) delete e.heavy;
    expect(() => act(JSON.parse(JSON.stringify(s)) as RunState, [{ action: 'attack', target: s.combat!.enemies[0]!.uid }])).not.toThrow();
    spawnEnemy({ s, c, rng: new Rng(1), changes: [] }, s.combat!, 'EN01');
    expect(s.combat!.enemies).toHaveLength(2);
  });
});

describe('キャラの能力値（合計35、得意と不得意をはっきり）', () => {
  it('合計は全員35。1人に1つ、ほかの誰にも負けない「8」があり、4以下の弱点もある', () => {
    const best = c.characters.map((ch) => {
      const v = Object.entries(ch.stats);
      expect(v.reduce((n, [, x]) => n + x, 0), ch.name).toBe(35);
      expect(Math.min(...v.map(([, x]) => x)), ch.name).toBeLessThanOrEqual(4);
      const top = v.filter(([, x]) => x >= 8);
      expect(top, ch.name).toHaveLength(1);
      return top[0]![0];
    });
    expect(new Set(best).size).toBe(c.characters.length);
  });
});

describe('能力値を上げる品と、拓也の修理', () => {
  it('どの能力値にも+1の装身具があり、街で見つかるか、八木質店に並ぶ', () => {
    const finds = c.locations.filter((l) => l.kind === 'area').flatMap((l) => byId(c.lootPools, l.lootPool).entries.map((e) => e.id));
    for (const stat of ['STR', 'AGI', 'INT', 'PER', 'WIL', 'CHA'] as const) {
      const it = c.items.find((i) => i.category === 'accessory' && !i.noTrade && i.statBonus?.[stat] === 1);
      expect(it, stat).toBeDefined();
      expect(finds, stat).toContain(it!.id);
      expect(c.shop.stock.map((g) => g.id), stat).toContain(it!.id);
      const s = newRun(c, 'aoi', 'aoi_a', 1);
      s.equipment.accessory = null;
      const base = effectiveStat(s, c, stat);
      s.equipment.accessory = { itemId: it!.id, qty: 1 };
      expect(effectiveStat(s, c, stat), stat).toBe(base + 1);
    }
  });

  it('拓也は、どちらの特性でも車の修理の判定+2', () => {
    for (const set of ['takuya_a', 'takuya_b']) {
      const s = newRun(c, 'takuya', set, 1);
      // 知力6＋工具箱2＋拓也2
      expect(repairMod(s, c)).toBe(10);
    }
    expect(repairMod(newRun(c, 'toko', 'toko_a', 1), c)).toBe(8);
  });
});

describe('主ごとの語り', () => {
  it('手がかりがあると、主ごとの文が出る。大きな一撃の前ぶれも、主ごと', () => {
    for (const boss of BOSSES) {
      const n = boss.narration;
      const s = fight([boss.id], 3, { hint: true });
      const e = s.combat!.enemies[0]!;
      const own = (n.known ?? []).map((x) => x.split('\n')[1]!.replaceAll('{who}', n.who).replaceAll('{me}', '葵'));
      if (boss.echo) expect(s.combat!.roundLog.some((x) => own.some((y) => x.includes(y))), boss.id).toBe(true);
      Object.assign(e, { intent: 'bite', heavy: true });
      const sign = signLine({ s, c }, s.combat!, e);
      expect(n.heavySign!.map((x) => x.replaceAll('{who}', n.who).replaceAll('{me}', '葵')), boss.id).toContain(sign);
    }
  });

  it('続けて来る主は、2回めの前に、その主の動きを語る。止まっていれば出ない', () => {
    const def = byId(c.enemies, 'BOSS_FOREMAN');
    const line = def.narration.move![0]!.split('\n')[1]!;
    const s = fight(['BOSS_FOREMAN'], 2);
    s.player.hp = 200;
    const e = s.combat!.enemies[0]!;
    e.intent = 'bite';
    expect(act(s, [{ action: 'guard' }]).combat!.roundLog.join('\n')).toContain(line);
    Object.assign(e, { intent: 'stunned', stun: 2 });
    expect(act(s, [{ action: 'guard' }]).combat!.roundLog.join('\n')).not.toContain(line);
  });
});

describe('活路の途中の戦い', () => {
  const NODES: Record<string, string> = { q_bus: 'queue', q_delivery: 'cart', q_school: 'shoes', q_father: 'back', q_garage: 'neighbor', q_hospital: 'lift', q_river: 'angler' };
  const fights = (o: unknown): string[][] =>
    !o || typeof o !== 'object' ? [] : [...('type' in o && o.type === 'combat' && 'enemies' in o ? [o.enemies as string[]] : []), ...Object.values(o).flatMap(fights)];

  it('どの活路にも、主までの道に、ふつうの敵との戦いがある', () => {
    for (const q of c.quests) {
      const evs = q.stages.map((st) => byId(c.events, st.eventId));
      const all = evs.flatMap(fights).filter((en) => en.every((id) => !byId(c.enemies, id).isBoss));
      expect(all.length, q.id).toBeGreaterThan(0);
    }
  });

  it.each(Object.entries(NODES))('%s：戦わずに通る道が2つあり、どの道でも次へ進む。勝って離れても、同じ戦いはくり返さない', (qid, nodeId) => {
    const quest = byId(c.quests, qid);
    const ev = byId(c.events, quest.stages[0]!.eventId);
    const choices = ev.nodes[nodeId]!.choices;
    expect(choices.map((x) => x.kind)).toEqual(['check', 'auto', 'locked']);
    // 判定に成功・残響で応える：戦いにならない。先へ進む道がある
    const reaches = (o: { effects?: { type: string }[]; next?: unknown } | undefined, depth = 0): boolean => {
      if (!o || depth > 4) return false;
      if (o.effects?.some((e) => 'stageId' in e && e.stageId === quest.stages[1]!.id)) return true;
      const next = typeof o.next === 'string' ? ev.nodes[o.next] : undefined;
      return !!next && next.choices.every((x) => reaches(x.success, depth + 1));
    };
    for (const x of [choices[0]!, choices[2]!]) {
      expect(fights(x.success), x.id).toEqual([]);
      expect(reaches(x.success), x.id).toBe(true);
    }
    // 戦いのあと：残った場面のどの選択肢でも、段階が進む
    for (const o of [choices[0]!.failure!, choices[1]!.success]) {
      const f = o.effects!.find((e) => e.type === 'combat')!;
      expect('onWin' in f && f.onWin && ev.nodes[f.onWin]!.choices.every((x) => reaches(x.success)), String(o.text)).toBe(true);
    }
  });
});
