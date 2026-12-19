/**
 * AP戦闘（GDD 7章）。行動を予約し、まとめて実行する。
 * 全員が全力疾走する前提で、距離は「守るもの」。騒音と残響を扱う。
 */
import { byId } from './content';
import {
  addAreaNoise,
  addMaterial,
  addTime,
  BASE_AP,
  changeDespair,
  changeHp,
  changeMind,
  checkDefeat,
  checkMod,
  gainXp,
  individualKnown,
  revealStep,
  XP,
  conditionDecodeMod,
  conditionFleeMod,
  conditionHitMod,
  type Ctx,
  hasCondition,
  hasTrait,
  nightPenalty,
  removeCondition,
  removeItem,
} from './rules';
import type {
  CombatAction,
  CombatActionId,
  CombatState,
  Content,
  Distance,
  EnemyDef,
  EnemyState,
  IntentKind,
  ItemDef,
  RunState,
} from './types';

export const ACTION_DEFS: Record<CombatActionId, { label: string; ap: number; needsTarget: boolean; help: string }> = {
  attack: { label: '攻撃', ap: 4, needsTarget: true, help: '武器で攻撃する。騒音は武器しだい' },
  strong: { label: '強攻撃', ap: 6, needsTarget: true, help: 'ダメージ1.8倍。外すと体勢を崩す（次のAP−2）' },
  push: { label: '押し返す', ap: 3, needsTarget: true, help: '接触中の敵を中距離へ。ダメージ2' },
  guard: { label: '構える', ap: 3, needsTarget: false, help: '次の敵の攻撃を受けにくくする' },
  decoy: { label: '囮を投げる', ap: 2, needsTarget: true, help: '敵の次の行動を囮に向け、騒音を移す' },
  aim: { label: '狙う', ap: 2, needsTarget: false, help: '次の攻撃の命中+2' },
  heal: { label: '応急処置', ap: 5, needsTarget: false, help: '治療品を使う' },
  shake: { label: '振りほどく', ap: 4, needsTarget: false, help: '掴まれた状態から抜け出す' },
  observe: { label: '観察する', ap: 2, needsTarget: true, help: '応え方が1手分かる（感覚）' },
  answer: { label: '残響に応える', ap: 2, needsTarget: true, help: '応え方を順に選ぶ。正解で停止、失敗で激昂' },
  flee: { label: '逃げる', ap: 7, needsTarget: false, help: '敏捷で判定。遠いほど有利' },
};

const UNARMED: NonNullable<ItemDef['weapon']> = { damage: 2, accuracy: 0, reach: 'contact', pushBonus: 0, noise: 1 };
const HIT_TARGET = 7;
const MAX_REINFORCEMENTS = 2;
const MAX_ANSWERS = 2;
const MAX_RAGE = 4;

export const DIST_LABEL: Record<Distance, string> = { far: '遠', mid: '中', contact: '接触' };
export const INTENT_LABEL: Record<IntentKind | 'stunned' | 'left', { sign: string; action: string }> = {
  sprint: { sign: '身をかがめている', action: '疾走' },
  grab: { sign: '腕を伸ばしている', action: '掴み' },
  bite: { sign: '口を開いている', action: '噛みつき' },
  echo: { sign: '立ち止まっている', action: '残響' },
  knock: { sign: '体を震わせている', action: '叩く（騒音）' },
  stunned: { sign: '動きを止めている', action: '行動しない' },
  left: { sign: '去っていく', action: '離脱' },
};

// ---------------------------------------------------------------- 準備

export function apMax(s: RunState, c: Content): number {
  let ap = BASE_AP + (hasTrait(s, c, 'apBonus')?.value ?? 0);
  if (s.combat?.offBalance) ap -= 2;
  return ap;
}

function weaponOf(s: RunState, c: Content): NonNullable<ItemDef['weapon']> {
  const w = s.equipment.weapon;
  return w ? (byId(c.items, w.itemId).weapon ?? UNARMED) : UNARMED;
}

function pickIntent(ctx: Ctx, e: EnemyState): EnemyState['intent'] {
  if (e.dead) return 'left';
  if (e.stun > 0) return 'stunned';
  if (e.distance !== 'contact') return 'sprint';
  const def = byId(ctx.c.enemies, e.enemyId);
  return ctx.rng.weighted(def.contactPool.map((p) => ({ value: p.intent, weight: p.weight }))) ?? 'bite';
}

export function spawnEnemy(ctx: Ctx, cs: CombatState, enemyId: string, distance: Distance, stun = 0): EnemyState {
  const def = byId(ctx.c.enemies, enemyId);
  // 応え方：最初の手は種類ごとに決まり、残りは1体ごとに違う（GDD v0.5 8.2）
  const ans = def.echo.answer;
  const pool = ans.pool.slice();
  const answer = ans.fixed.slice();
  while (answer.length < ans.length && pool.length > 0) answer.push(pool.splice(ctx.rng.int(0, pool.length - 1), 1)[0] ?? 0);
  const e: EnemyState = {
    uid: cs.nextUid++,
    enemyId,
    hp: def.hp,
    distance,
    intent: 'sprint',
    stun,
    answered: 0,
    rage: 0,
    answer,
    known: 0,
    decoded: ctx.s.decoded.includes(enemyId),
    dead: false,
  };
  e.intent = pickIntent(ctx, e);
  cs.enemies.push(e);
  return e;
}

export function startCombat(
  ctx: Ctx,
  opts: { enemies: string[]; distance: Distance; stunRounds?: number; onWin?: string | null },
): void {
  const cs: CombatState = {
    round: 1,
    enemies: [],
    noise: 0,
    reinforcements: 0,
    nextUid: 1,
    restrained: false,
    offBalance: false,
    guard: false,
    aim: 0,
    roundLog: [],
    onWin: opts.onWin ?? null,
    bossFight: false,
    over: null,
    summary: [],
  };
  for (const id of opts.enemies) {
    const def = byId(ctx.c.enemies, id);
    if (def.isBoss) cs.bossFight = true;
    const e = spawnEnemy(ctx, cs, id, opts.distance, opts.stunRounds ?? 0);
    cs.roundLog.push(def.introText);
    cs.roundLog.push(`「${def.echo.lines[0] ?? '……'}」`);
    if (e.stun > 0) cs.roundLog.push(`${def.name}は、まだ動かない。`);
  }
  ctx.s.combat = cs;
  ctx.s.flags['lastCombatReinforced'] = false;
}

// ---------------------------------------------------------------- 予約の検証

export interface ReserveCheck {
  ok: boolean;
  reason?: string;
}

/** 予約できるか（UIのボタンの有効・無効にも使う） */
export function canReserve(s: RunState, c: Content, queue: CombatAction[], next: CombatAction): ReserveCheck {
  const cs = s.combat;
  if (!cs || cs.over) return { ok: false, reason: '戦闘中ではない' };
  const def = ACTION_DEFS[next.action];
  const used = queue.reduce((sum, a) => sum + ACTION_DEFS[a.action].ap, 0);
  if (used + def.ap > apMax(s, c)) return { ok: false, reason: 'APが足りない' };
  const target = next.target !== undefined ? cs.enemies.find((e) => e.uid === next.target && !e.dead) : undefined;
  if (def.needsTarget && !target) return { ok: false, reason: '相手がいない' };
  const restrainedBlock: CombatActionId[] = ['push', 'heal', 'flee', 'guard'];
  if (cs.restrained && restrainedBlock.includes(next.action)) return { ok: false, reason: '掴まれていてできない' };
  const weapon = weaponOf(s, c);
  const queued = (id: CombatActionId): number => queue.filter((a) => a.action === id).length;
  switch (next.action) {
    case 'attack':
    case 'strong': {
      if (!target) return { ok: false };
      const inReach = target.distance === 'contact' || (target.distance === 'mid' && weapon.reach === 'mid');
      if (!inReach) return { ok: false, reason: '届かない' };
      if (next.action === 'strong' && s.player.conditions.some((x) => byId(c.conditions, x.id).noStrongAttack))
        return { ok: false, reason: '肋骨が痛んでできない' };
      return { ok: true };
    }
    case 'push':
      if (target?.distance !== 'contact') return { ok: false, reason: '接触していない' };
      return { ok: true };
    case 'decoy': {
      const decoys = s.inventory.filter((e) => byId(c.items, e.itemId).category === 'decoy').reduce((n, e) => n + e.qty, 0);
      if (decoys <= queued('decoy')) return { ok: false, reason: '囮がない' };
      return { ok: true };
    }
    case 'heal': {
      const meds = s.inventory.filter((e) => byId(c.items, e.itemId).category === 'medical').reduce((n, e) => n + e.qty, 0);
      if (meds <= queued('heal')) return { ok: false, reason: '治療品がない' };
      return { ok: true };
    }
    case 'shake':
      if (!cs.restrained) return { ok: false, reason: '掴まれていない' };
      return { ok: true };
    case 'observe':
      if (target && individualKnown(s, c, target) >= target.answer.length) return { ok: false, reason: 'もう分かっている' };
      return { ok: true };
    case 'answer': {
      if (!target) return { ok: false };
      if (target.answered + queue.filter((a) => a.action === 'answer' && a.target === target.uid).length >= MAX_ANSWERS)
        return { ok: false, reason: 'もう通じない' };
      // UIのボタン判定では順番がまだないので、順番の中身は実行時に確かめる
      if (next.sequence) {
        const ans = byId(c.enemies, target.enemyId).echo.answer;
        if (next.sequence.length !== ans.length || next.sequence.some((i) => i < 0 || i >= ans.options.length))
          return { ok: false, reason: '応え方の数が合わない' };
      }
      return { ok: true };
    }
    case 'flee':
      if (cs.bossFight) return { ok: false, reason: 'ここからは逃げられない' };
      if (queued('flee') > 0) return { ok: false };
      return { ok: true };
    default:
      return { ok: true };
  }
}

// ---------------------------------------------------------------- 実行

function addNoise(ctx: Ctx, cs: CombatState, value: number): void {
  if (value === 0) return;
  let v = value;
  if (v >= 2) {
    const cal = byId(ctx.c.calamities, ctx.s.calamityId);
    v = Math.max(1, v - cal.noiseReduce);
  }
  cs.noise = Math.max(0, Math.min(10, cs.noise + v));
}

function enemyName(ctx: Ctx, e: EnemyState): string {
  return byId(ctx.c.enemies, e.enemyId).name;
}

function alive(cs: CombatState): EnemyState[] {
  return cs.enemies.filter((e) => !e.dead);
}

/** 命中は感覚（PER）、ダメージは筋力（STR）で補正する（GDD 5.1） */
function playerHitMod(ctx: Ctx): number {
  const { s, c } = ctx;
  return (s.player.stats.PER - 3) + conditionHitMod(s, c) - s.player.fatigue - nightPenalty(s, c) - (s.player.mind <= 5 ? 1 : 0);
}

export function weaponDamage(s: RunState, c: Content, strong: boolean): number {
  const base = weaponOf(s, c).damage + Math.max(0, s.player.stats.STR - 3);
  return strong ? Math.floor(base * 1.8) : base;
}

function wearWeapon(ctx: Ctx, log: string[]): void {
  const w = ctx.s.equipment.weapon;
  if (!w || w.durability === undefined) return;
  w.durability -= 1;
  if (w.durability <= 0) {
    log.push(`${byId(ctx.c.items, w.itemId).name}が壊れた。`);
    ctx.s.equipment.weapon = null;
  }
}

function killEnemy(ctx: Ctx, e: EnemyState, log: string[]): void {
  e.dead = true;
  e.intent = 'left';
  ctx.s.stats.kills++;
  log.push(`${enemyName(ctx, e)}は動かなくなった。`);
}

function playerAction(ctx: Ctx, cs: CombatState, a: CombatAction, log: string[]): void {
  const { s, c, rng } = ctx;
  const target = a.target !== undefined ? cs.enemies.find((e) => e.uid === a.target && !e.dead) : undefined;
  const def = ACTION_DEFS[a.action];
  if (def.needsTarget && !target) {
    log.push(`（${def.label}：相手がいない）`);
    return;
  }
  const weapon = weaponOf(s, c);
  switch (a.action) {
    case 'attack':
    case 'strong': {
      if (!target) return;
      const inReach = target.distance === 'contact' || (target.distance === 'mid' && weapon.reach === 'mid');
      if (!inReach) {
        log.push(`（${def.label}：届かない）`);
        return;
      }
      const strong = a.action === 'strong';
      const mod = playerHitMod(ctx) + weapon.accuracy + cs.aim - (cs.restrained ? 2 : 0);
      cs.aim = 0;
      const roll = rng.roll2d6();
      addNoise(ctx, cs, weapon.noise + (strong ? 1 : 0));
      if (roll + mod >= HIT_TARGET) {
        const dmg = weaponDamage(s, c, strong);
        target.hp -= dmg;
        log.push(`${strong ? '渾身の一撃' : '攻撃'}が${enemyName(ctx, target)}に当たった。（${dmg}ダメージ）`);
        wearWeapon(ctx, log);
        if (target.hp <= 0) killEnemy(ctx, target, log);
      } else {
        log.push(`${strong ? '渾身の一撃' : '攻撃'}は外れた。`);
        if (strong) {
          cs.offBalance = true;
          log.push('体勢を崩した。（次のラウンドのAP−2）');
        }
      }
      return;
    }
    case 'push': {
      if (!target) return;
      if (target.distance !== 'contact') {
        log.push('（押し返す：接触していない）');
        return;
      }
      addNoise(ctx, cs, 1);
      const roll = rng.roll2d6();
      if (roll + (s.player.stats.STR - 3) + weapon.pushBonus >= HIT_TARGET) {
        target.distance = 'mid';
        target.hp -= 2;
        cs.restrained = false;
        log.push(`${enemyName(ctx, target)}を突き放した。（距離：中）`);
        if (target.hp <= 0) killEnemy(ctx, target, log);
      } else {
        log.push(`${enemyName(ctx, target)}は押し返せなかった。`);
      }
      return;
    }
    case 'guard':
      cs.guard = true;
      log.push('身構えた。');
      return;
    case 'aim':
      cs.aim = Math.min(4, cs.aim + 2);
      log.push('相手の動きをよく見た。（命中+2）');
      return;
    case 'decoy': {
      if (!target) return;
      const entry = s.inventory.find((e) => byId(c.items, e.itemId).category === 'decoy');
      if (!entry) {
        log.push('（囮がない）');
        return;
      }
      const item = byId(c.items, entry.itemId);
      removeItem(ctx, entry.itemId, 1);
      target.stun = Math.max(target.stun, item.decoy?.rounds ?? 1);
      target.intent = 'stunned';
      if (target.distance === 'contact') target.distance = 'mid';
      if (cs.restrained) cs.restrained = false;
      cs.noise = Math.max(0, cs.noise - 2);
      log.push(`${item.name}を投げた。${enemyName(ctx, target)}は音のほうへ向かった。（騒音−2）`);
      return;
    }
    case 'heal': {
      const entry = s.inventory.find((e) => byId(c.items, e.itemId).category === 'medical');
      if (!entry) {
        log.push('（治療品がない）');
        return;
      }
      const hpBefore = s.player.hp;
      useItemEffect(ctx, entry.itemId);
      removeItem(ctx, entry.itemId, 1);
      log.push(`${byId(c.items, entry.itemId).name}を使った。（体力+${s.player.hp - hpBefore}）`);
      return;
    }
    case 'shake': {
      if (!cs.restrained) return;
      addNoise(ctx, cs, 1);
      if (rng.roll2d6() + (s.player.stats.STR - 3) >= HIT_TARGET) {
        cs.restrained = false;
        log.push('腕を振りほどいた。');
      } else log.push('振りほどけない。');
      return;
    }
    case 'observe': {
      if (!target) return;
      const enemy = byId(c.enemies, target.enemyId);
      const mod = checkMod(s, c, 'PER') + conditionDecodeMod(s, c);
      if (rng.roll2d6() + mod >= enemy.echo.decodeDifficulty) {
        const wasDecoded = s.decoded.includes(enemy.id);
        const opt = revealStep(ctx, target);
        if (opt === null) return;
        log.push(enemy.echo.answer.hints[opt] ?? '');
        gainXp(ctx, XP.observe);
        if (!wasDecoded && s.decoded.includes(enemy.id)) {
          for (const e of cs.enemies) if (e.enemyId === enemy.id) e.decoded = true;
          log.push(`正体が分かった——${enemy.echo.revealText}`);
        }
      } else log.push(`「${enemy.echo.lines[rng.int(0, enemy.echo.lines.length - 1)] ?? '……'}」\n言葉の意味は、まだ読み取れない。`);
      return;
    }
    case 'answer': {
      if (!target) return;
      const enemy = byId(c.enemies, target.enemyId);
      const w = enemy.echo.weakness;
      const ans = enemy.echo.answer;
      if (target.answered >= MAX_ANSWERS) {
        log.push(`${enemy.name}には、もう通じない。`);
        return;
      }
      const seq = a.sequence ?? [];
      log.push(seq.map((i) => ans.options[i] ?? '……').join(' → '));
      const correct = seq.length === target.answer.length && seq.every((v, i) => v === target.answer[i]);
      if (!correct) {
        // 失敗：激昂して攻撃力が上がり、すぐに襲ってくる（GDD v0.5 8.2）
        target.rage = Math.min(MAX_RAGE, target.rage + 2);
        target.stun = 0;
        target.intent = target.distance === 'contact' ? 'bite' : 'sprint';
        log.push(ans.wrongText);
        log.push(`（${enemy.name}が激昂した：攻撃力+${target.rage}）`);
        return;
      }
      target.answered++;
      target.stun = Math.max(target.stun, w.stunRounds);
      target.intent = 'stunned';
      cs.restrained = false;
      log.push(w.text);
      gainXp(ctx, XP.answer);
      // 正解した1体の応え方は全部分かる。種類としては、決まった手（正体）だけを覚える
      target.known = target.answer.length;
      if ((s.echoKnown[enemy.id] ?? 0) < ans.fixed.length) {
        s.echoKnown[enemy.id] = ans.fixed.length;
        if (!s.decoded.includes(enemy.id)) s.decoded.push(enemy.id);
        for (const e of cs.enemies) if (e.enemyId === enemy.id) e.decoded = true;
      }
      if (w.noiseDelta !== 0) cs.noise = Math.max(0, cs.noise + w.noiseDelta);
      if (w.mindCost > 0) {
        const before = s.player.mind;
        changeMind(ctx, -w.mindCost);
        if (before !== s.player.mind) log.push(`（精神力−${before - s.player.mind}）`);
      }
      return;
    }
    case 'flee': {
      if (cs.bossFight || cs.restrained) {
        log.push('（逃げられない）');
        return;
      }
      addNoise(ctx, cs, 1);
      const living = alive(cs);
      const nearest = living.some((e) => e.distance === 'contact') ? 'contact' : living.some((e) => e.distance === 'mid') ? 'mid' : 'far';
      const distBonus = nearest === 'far' ? 2 : nearest === 'mid' ? 0 : -2;
      const enemyBonus = Math.max(0, ...living.map((e) => byId(c.enemies, e.enemyId).fleeBonus ?? 0));
      const mod = checkMod(s, c, 'AGI') + distBonus + enemyBonus + conditionFleeMod(s, c);
      if (rng.roll2d6() + mod >= 8) {
        cs.over = 'fled';
        log.push('全力で走った。背後の足音が、雨の中に消えていく。');
      } else {
        log.push('逃げ道をふさがれた！');
        const biter = living.find((e) => e.distance === 'contact') ?? living[0];
        if (biter) enemyBite(ctx, cs, biter, log);
      }
      return;
    }
  }
}

/** 治療・食事のアイテム効果（体力・精神力・状態の回復） */
export function useItemEffect(ctx: Ctx, itemId: string): void {
  const { s, c } = ctx;
  const use = byId(c.items, itemId).use;
  if (!use) return;
  const bonus = hasTrait(s, c, 'healBonus');
  if (use.hp) changeHp(ctx, Math.floor(use.hp * (1 + (bonus ? bonus.percent / 100 : 0))));
  if (use.mind) changeMind(ctx, use.mind);
  for (const id of use.cures ?? []) if (hasCondition(s, id)) removeCondition(ctx, id);
}

function enemyBite(ctx: Ctx, cs: CombatState, e: EnemyState, log: string[]): void {
  const { s, c, rng } = ctx;
  const def = byId(c.enemies, e.enemyId);
  let dmg = def.power + e.rage + (cs.restrained ? 2 : 0) - (cs.guard ? 2 : 0);
  const armor = s.equipment.armor;
  if (armor) {
    dmg -= byId(c.items, armor.itemId).armor?.biteReduce ?? 0;
    if (armor.durability !== undefined) {
      armor.durability -= 1;
      if (armor.durability <= 0) {
        log.push(`${byId(c.items, armor.itemId).name}がちぎれ落ちた。`);
        s.equipment.armor = null;
      }
    }
  }
  dmg = Math.max(1, dmg);
  log.push(def.hitTexts[rng.int(0, 2)] ?? '噛みつかれた。');
  const before = s.player.hp;
  if (def.damageType !== 'mind') changeHp(ctx, -dmg);
  if (def.damageType !== 'hp') changeMind(ctx, -1);
  log.push(`（体力−${before - s.player.hp}${def.damageType !== 'hp' ? '、精神力−1' : ''}）`);
}

function enemyAct(ctx: Ctx, cs: CombatState, e: EnemyState, log: string[]): void {
  const { s, c, rng } = ctx;
  const def: EnemyDef = byId(c.enemies, e.enemyId);
  switch (e.intent) {
    case 'left':
      return;
    case 'stunned':
      log.push(`${def.name}は動かない。`);
      return;
    case 'sprint':
      if (e.distance !== 'contact') {
        e.distance = 'contact';
        log.push(`${def.name}が全力で走ってきた！（距離：接触）`);
      }
      return;
    case 'echo': {
      log.push(`${def.name}「${def.echo.lines[rng.int(0, def.echo.lines.length - 1)] ?? '……'}」`);
      if (def.damageType !== 'hp') {
        const before = s.player.mind;
        changeMind(ctx, -1);
        if (before !== s.player.mind) log.push('（精神力−1）');
      }
      return;
    }
    case 'knock':
      addNoise(ctx, cs, 1);
      log.push(`${def.name}が近くの扉を叩いた。（騒音+1）`);
      return;
    case 'grab': {
      if (e.distance !== 'contact') {
        log.push(`${def.name}の腕は、空をつかんだ。`);
        return;
      }
      const resist = rng.roll2d6() + (s.player.stats.STR - 3) + (cs.guard ? 3 : 0);
      if (resist >= 9) log.push(`${def.name}の腕を払いのけた。`);
      else {
        cs.restrained = true;
        log.push(`${def.name}に掴まれた！（逃げる・押し返すができない）`);
      }
      return;
    }
    case 'bite':
      if (e.distance !== 'contact') {
        log.push(`${def.name}は空を噛んだ。`);
        return;
      }
      enemyBite(ctx, cs, e, log);
      return;
  }
}

function endCombat(ctx: Ctx, cs: CombatState, result: 'win' | 'fled' | 'lose'): void {
  const { s, c, rng } = ctx;
  cs.over = result;
  s.stats.battles++;
  const summary: string[] = [];
  const outer: string[] = ctx.changes;
  ctx.changes = summary;
  if (result !== 'lose') gainXp(ctx, cs.bossFight ? XP.bossCombat : XP.combat);
  if (result === 'win') {
    summary.push('切り抜けた。');
    for (const e of cs.enemies) {
      if (!e.dead) continue;
      for (const d of byId(c.enemies, e.enemyId).drop) if (rng.next() < d.chance) addMaterial(ctx, d.materialId, d.qty);
    }
  } else if (result === 'fled') {
    summary.push('逃げ切った。');
    s.stats.fled++;
    changeDespair(ctx, 2);
  }
  const left = Math.floor(cs.noise / 2);
  if (left > 0 && result !== 'lose') addAreaNoise(ctx, left);
  for (const cond of s.player.conditions.slice()) {
    if (byId(c.conditions, cond.id).cure.afterCombat) {
      s.player.conditions = s.player.conditions.filter((x) => x.id !== cond.id);
      summary.push(`「${byId(c.conditions, cond.id).name}」がおさまった`);
    }
  }
  cs.summary = summary;
  ctx.changes = outer;
  checkDefeat(ctx);
}

/** 予約した行動をまとめて実行し、1ラウンドを進める */
export function executeRound(ctx: Ctx, actions: CombatAction[]): void {
  const { s, c } = ctx;
  const cs = s.combat;
  if (!cs || cs.over) throw new Error('戦闘中ではない');
  // 予約の検証（全体を順に確かめる）
  const queue: CombatAction[] = [];
  for (const a of actions) {
    const check = canReserve(s, c, queue, a);
    if (!check.ok) throw new Error(`予約できない行動：${a.action}（${check.reason ?? ''}）`);
    queue.push(a);
  }
  cs.offBalance = false;
  cs.guard = false;
  const log: string[] = [];
  const outer = ctx.changes;
  ctx.changes = [];

  for (const a of queue) {
    playerAction(ctx, cs, a, log);
    if (cs.over === 'fled' || s.player.hp <= 0 || s.player.mind <= 0) break;
    if (alive(cs).length === 0) break;
  }

  if (!cs.over && alive(cs).length > 0 && s.player.hp > 0 && s.player.mind > 0) {
    const order = alive(cs).sort((a, b) => byId(c.enemies, b.enemyId).speed - byId(c.enemies, a.enemyId).speed || a.uid - b.uid);
    for (const e of order) {
      if (e.dead) continue;
      enemyAct(ctx, cs, e, log);
      if (e.stun > 0) e.stun--;
      if (s.player.hp <= 0 || s.player.mind <= 0) break;
    }
    // 騒音による増援（GDD 7.4）
    if (cs.reinforcements < MAX_REINFORCEMENTS && s.player.hp > 0) {
      const sure = cs.noise >= 8;
      const maybe = cs.noise >= 5 && ctx.rng.next() < 0.5;
      if (sure || maybe) {
        const loc = byId(c.locations, s.locationId);
        const pool = loc.encounterPool.length ? loc.encounterPool : [{ enemyId: 'EN01', weight: 1 }];
        const id = ctx.rng.weighted(pool.map((p) => ({ value: p.enemyId, weight: p.weight }))) ?? 'EN01';
        spawnEnemy(ctx, cs, id, 'far');
        cs.reinforcements++;
        s.flags['lastCombatReinforced'] = true;
        log.push(`騒ぎを聞きつけて、${byId(c.enemies, id).name}が現れた！`);
        changeDespair(ctx, 1);
      }
    }
  }

  addTime(ctx, 1);
  const sideEffects = ctx.changes.filter((t) => !t.startsWith('体力') && !t.startsWith('精神力'));
  log.push(...sideEffects);
  ctx.changes = outer;

  // 結果
  cs.roundLog = log;
  if (s.player.hp <= 0 || s.player.mind <= 0 || s.despair >= 100) {
    endCombat(ctx, cs, 'lose');
    return;
  }
  if (cs.over === 'fled') {
    endCombat(ctx, cs, 'fled');
    return;
  }
  if (alive(cs).length === 0) {
    endCombat(ctx, cs, 'win');
    return;
  }
  for (const e of alive(cs)) e.intent = pickIntent(ctx, e);
  cs.round++;
}

/** 囮・治療品の数（UI表示用） */
export function itemCountByCategory(s: RunState, c: Content, category: ItemDef['category']): number {
  return s.inventory.filter((e) => byId(c.items, e.itemId).category === category).reduce((n, e) => n + e.qty, 0);
}

