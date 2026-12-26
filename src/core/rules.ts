/**
 * 共通のルール処理：時間、絶望値、体力・精神力、状態、所持品、判定。
 * すべて Ctx（処理中の状態のコピー＋乱数）を書き換える。DOMには触れない。
 */
import { byId } from './content';
import { hasClue, offeredSpots, searchesLeft, truthOf } from './mystery';
import type { Rng } from './rng';
import type { CheckResult, CompanionBuff, Condition, ConditionDef, Content, EnemyState, InvEntry, ItemDef, LootPoolDef, MealDef, MealEffect, RunState, RunStats, Stat, TraitEffect } from './types';

export interface Ctx {
  s: RunState;
  c: Content;
  rng: Rng;
  /** 「絶望値 +2」など、プレイヤーに見せる変化の一覧 */
  changes: string[];
}

export const INVENTORY_SLOTS = 8;
export const DESPAIR_REDUCTION_CAP = 40;
export const CONDITION_CAP = 4;
export const BASE_AP = 10;

/** リザルト用の記録に足す。前の版のセーブから続けたランでは、数えていなかった項目は数えないままにする（GDD C71） */
export function tally(s: RunState, key: keyof RunStats, n = 1): void {
  const v = s.stats[key];
  if (v !== undefined) s.stats[key] = v + n;
}

const sign = (n: number): string => (n >= 0 ? `+${n}` : `−${Math.abs(n)}`);

/** 仲間が同行しているか（噛まれて、まだ去っていない仲間を含む） */
export function hasCompanion(s: RunState): boolean {
  return s.companions.some((x) => x.status === 'with' || x.status === 'bitten');
}

/** 同行している仲間のバフ（仲間の状態と組で）。判定や精神力など、rules の中で使う分 */
function withBuffs(s: RunState, c: Content): { trust: number; buff: CompanionBuff }[] {
  return s.companions.filter((x) => x.status === 'with' || x.status === 'bitten').map((x) => ({ trust: x.trust, buff: byId(c.companions, x.id).buff }));
}

/** 同行している仲間の、精神力の減少を減らす量（ミオは信頼が高いと増える） */
export function companionMindGuard(s: RunState, c: Content): number {
  let n = 0;
  for (const { trust, buff: b } of withBuffs(s, c)) {
    if (b.type !== 'mindLossReduce') continue;
    n += b.braveTrust !== undefined && b.braveValue !== undefined && trust >= b.braveTrust ? b.braveValue : b.value;
  }
  return n;
}

/** 同行している仲間の、能力の判定への上乗せ */
export function companionCheckBonus(s: RunState, c: Content, stat: Stat): number {
  let n = 0;
  for (const { buff: b } of withBuffs(s, c)) if (b.type === 'checkBonus' && b.stat === stat) n += b.value;
  return n;
}

/** 同行している仲間の、解読（観察）への上乗せ */
export function companionDecodeBonus(s: RunState, c: Content): number {
  let n = 0;
  for (const { buff: b } of withBuffs(s, c)) if (b.type === 'decodeBonus') n += b.value;
  return n;
}

/** 同行している仲間の、戦闘のAPの上乗せ */
export function companionApBonus(s: RunState, c: Content): number {
  let n = 0;
  for (const { buff: b } of withBuffs(s, c)) if (b.type === 'apBonus') n += b.value;
  return n;
}

// ---------------------------------------------------------------- 感染度の段階（GDD 6.3）

export function infectionStage(s: RunState): 'none' | 'latent' | 'fever' | 'late' {
  const v = s.player.infection;
  if (v === null) return 'none';
  if (v >= 80) return 'late';
  if (v >= 60) return 'fever';
  return 'latent';
}

/** 感染度による判定の補正（発熱−1、末期−2） */
export function infectionCheckMod(s: RunState): number {
  const st = infectionStage(s);
  return st === 'late' ? -2 : st === 'fever' ? -1 : 0;
}

/** 発熱の段階では、残響の言葉が分かるようになる（解読+1） */
export function infectionDecodeMod(s: RunState): number {
  return infectionStage(s) === 'fever' ? 1 : 0;
}

/** 残響の台詞の {player} を、操作キャラの名前（下の名前）に置き換える（呼ぶ者） */
export function echoText(s: RunState, c: Content, text: string): string {
  if (!text.includes('{player}')) return text;
  const name = byId(c.characters, s.player.characterId).name;
  return text.replaceAll('{player}', name.split(' ')[1] ?? name);
}

// ---------------------------------------------------------------- 特性

/** 特性セットの効果と、レベルアップで取った特性の効果をすべて */
export function traitEffects(s: RunState, c: Content): TraitEffect[] {
  const ch = byId(c.characters, s.player.characterId);
  const set = ch.traitSets.find((t) => t.id === s.player.traitSetId);
  const out: TraitEffect[] = set ? [...set.effects] : [];
  for (const id of s.player.levelTraits) {
    const d = c.levelTraits.find((x) => x.id === id);
    if (d) out.push(...d.effects);
  }
  return out;
}

/** その種類の特性をすべて */
export function traitsOf<K extends TraitEffect['type']>(s: RunState, c: Content, type: K): Extract<TraitEffect, { type: K }>[] {
  return traitEffects(s, c).filter((t): t is Extract<TraitEffect, { type: K }> => t.type === type);
}

type ValueTrait = Extract<TraitEffect, { value: number }>['type'];
/** value を持つ特性の合計（同じ種類は足し合わせる） */
export function traitSum(s: RunState, c: Content, type: ValueTrait): number {
  return traitEffects(s, c).reduce((n, t) => n + (t.type === type && 'value' in t ? t.value : 0), 0);
}

export function hasTrait<K extends TraitEffect['type']>(
  s: RunState,
  c: Content,
  type: K,
): Extract<TraitEffect, { type: K }> | undefined {
  return traitEffects(s, c).find((t): t is Extract<TraitEffect, { type: K }> => t.type === type);
}

// ---------------------------------------------------------------- 時間

export function hourOf(clock: number): number {
  return Math.floor(clock / 60) % 24;
}

export function dayOf(clock: number): number {
  return Math.floor(clock / 1440) + 1;
}

export function isNight(clock: number): boolean {
  const h = hourOf(clock);
  return h >= 19 || h < 5;
}

export function periodOf(clock: number): '朝' | '昼' | '夕' | '夜' {
  const h = hourOf(clock);
  if (h >= 5 && h < 10) return '朝';
  if (h >= 10 && h < 16) return '昼';
  if (h >= 16 && h < 19) return '夕';
  return '夜';
}

export function clockText(clock: number): string {
  const h = hourOf(clock);
  const m = clock % 60;
  return `${dayOf(clock)}日目 ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')} ${periodOf(clock)}`;
}

/** 夜の不利（判定への補正）。懐中電灯・特性で打ち消せる。停電で悪化する */
export function nightPenalty(s: RunState, c: Content): number {
  if (!isNight(s.clock)) return 0;
  if (hasTrait(s, c, 'noNightPenalty')) return 0;
  // 手製のランタンを灯しているあいだは不利がない
  if ((s.player.lightUntil ?? 0) > s.clock) return 0;
  const acc = s.equipment.accessory;
  if (acc && byId(c.items, acc.itemId).accessory?.negatesNight) return 0;
  return s.worldChanges.some((id) => byId(c.worldChanges, id).effects.blackout) ? 2 : 1;
}

/** 時間を進める。出血、疲労、気配の減少もここで処理する */
export function addTime(ctx: Ctx, minutes: number): void {
  if (minutes <= 0) return;
  const { s, c } = ctx;
  const before = s.clock;
  s.clock += minutes;
  const after = s.clock;

  // 出血など、1時間ごとの体力減少
  const hours = Math.floor(after / 60) - Math.floor(before / 60);
  if (hours > 0) {
    let perHour = 0;
    for (const cond of s.player.conditions) perHour += byId(c.conditions, cond.id).hpPerHour ?? 0;
    if (perHour !== 0) changeHp(ctx, perHour * hours, '失血');
  }

  // 気配（騒音の残り）は3時間ごとに1減る（GDD C2）
  const ticks = Math.floor(after / NOISE_FADE_MINUTES) - Math.floor(before / NOISE_FADE_MINUTES);
  if (ticks > 0) {
    for (const key of Object.keys(s.areaNoise)) {
      s.areaNoise[key] = Math.max(0, (s.areaNoise[key] ?? 0) - ticks);
    }
  }

  // 疲労：覚醒8時間ごとに1段階（最大3）。七海［夜勤明け］は12時間ごと
  s.player.awakeMinutes += minutes;
  const interval = hasTrait(s, c, 'fatigueInterval')?.minutes ?? 480;
  const fatigue = Math.min(3, Math.floor(s.player.awakeMinutes / interval));
  if (fatigue > s.player.fatigue) ctx.changes.push(`疲労がたまった（判定−${fatigue}）`);
  s.player.fatigue = fatigue;
}

// ---------------------------------------------------------------- 数値の増減

export function despairStage(despair: number): number {
  if (despair >= 75) return 3;
  if (despair >= 50) return 2;
  if (despair >= 25) return 1;
  return 0;
}

/** free：部品を手に入れた時の報酬。「1周で下げられるのは40まで」に数えず、上限があっても必ず下がる（GDD C73） */
export function changeDespair(ctx: Ctx, delta: number, free = false): void {
  const { s } = ctx;
  let d = delta;
  if (d < 0 && !free) {
    const room = Math.max(0, DESPAIR_REDUCTION_CAP - s.despairReductionTotal);
    d = -Math.min(-d, room);
    s.despairReductionTotal += -d;
    if (d === 0) {
      ctx.changes.push('絶望値は、もう下がらない');
      return;
    }
  }
  const prev = s.despair;
  s.despair = Math.max(0, Math.min(100, s.despair + d));
  if (s.stats.despairMax !== undefined) s.stats.despairMax = Math.max(s.stats.despairMax, s.despair);
  const real = s.despair - prev;
  if (real !== 0) ctx.changes.push(`絶望値 ${sign(real)}`);
}

export function maxHp(s: RunState, c: Content): number {
  let mod = 0;
  for (const cond of s.player.conditions) mod += byId(c.conditions, cond.id).maxHpMod ?? 0;
  return Math.max(1, s.player.hpMax + mod);
}

/** 料理の効き目が続く時間（分）。千鶴がいる時に食べると長くなる（GDD C97） */
export const MEAL_MINUTES = 360;
export const MEAL_MINUTES_LONG = 540;

/** いま効いている料理。切れていれば null */
export function activeMeal(s: RunState, c: Content): (MealDef & { left: number }) | null {
  const m = s.player.meal;
  const def = m && m.until > s.clock ? byId(c.items, m.itemId).use?.meal : undefined;
  return m && def ? { ...def, left: m.until - s.clock } : null;
}

export function mealValue(s: RunState, c: Content, effect: MealEffect): number {
  const m = activeMeal(s, c);
  return m?.effect === effect ? m.value : 0;
}

export function changeHp(ctx: Ctx, delta: number, label = '体力'): void {
  const { s, c } = ctx;
  const prev = s.player.hp;
  s.player.hp = Math.max(0, Math.min(maxHp(s, c), s.player.hp + delta));
  // 雑炊：倒れる一撃を、1回だけ体力1でこらえる。こらえたら、効き目は終わる
  const meal = activeMeal(s, c);
  if (prev > 0 && s.player.hp <= 0 && meal?.effect === 'endure') {
    s.player.hp = meal.value;
    delete s.player.meal;
    ctx.changes.push(`${meal.label}のおかげで、こらえた`);
  }
  const real = s.player.hp - prev;
  if (real !== 0) ctx.changes.push(label === '体力' ? `体力 ${sign(real)}` : `${label}：体力 ${sign(real)}`);
}

export function changeMind(ctx: Ctx, delta: number): void {
  const { s, c } = ctx;
  let d = delta;
  if (d < 0) {
    const reduce = hasTrait(s, c, 'mindLossReduce');
    let guard = companionMindGuard(s, c);
    if (reduce && (!reduce.needsCompanion || hasCompanion(s))) guard += reduce.value;
    guard += mealValue(s, c, 'mindGuard');
    if (guard > 0) d = Math.min(0, d + guard);
  }
  const prev = s.player.mind;
  s.player.mind = Math.max(0, Math.min(s.player.mindMax, s.player.mind + d));
  const real = s.player.mind - prev;
  if (real !== 0) ctx.changes.push(`精神力 ${sign(real)}`);
}

export function addAreaNoise(ctx: Ctx, value: number): void {
  const { s } = ctx;
  const loc = s.locationId;
  // ［忍び足］とカレーの匂い：増えるときだけ変わる
  const v = value > 0 ? Math.max(0, value - traitSum(s, ctx.c, 'noiseReduce') + (activeMeal(s, ctx.c)?.smell ?? 0)) : value;
  s.areaNoise[loc] = Math.max(0, Math.min(10, (s.areaNoise[loc] ?? 0) + v));
  if (v > 0) ctx.changes.push(`気配 +${v}`);
}

// ---------------------------------------------------------------- 状態（負傷）

export function hasCondition(s: RunState, id: string): boolean {
  return s.player.conditions.some((x) => x.id === id);
}

export function addCondition(ctx: Ctx, id: string): void {
  const { s, c } = ctx;
  const def = byId(c.conditions, id);
  if (hasCondition(s, id)) return;
  if (s.player.conditions.length >= CONDITION_CAP) {
    ctx.changes.push(`これ以上は耐えられない（${def.name}の代わりに）`);
    changeHp(ctx, -5);
    return;
  }
  s.player.conditions.push({ id, rests: 0 });
  ctx.changes.push(`状態「${def.name}」`);
}

export function removeCondition(ctx: Ctx, id: string): void {
  const { s, c } = ctx;
  const before = s.player.conditions.length;
  s.player.conditions = s.player.conditions.filter((x) => x.id !== id);
  if (s.player.conditions.length < before) ctx.changes.push(`「${byId(c.conditions, id).name}」が治った`);
  // 最大体力が戻っても、今の体力は増やさない（上限だけ戻る）
  s.player.hp = Math.min(s.player.hp, maxHp(s, c));
}

/** 状態の治し方を文で返す（ステータス画面用） */
export function cureText(c: Content, id: string): string {
  const cure = byId(c.conditions, id).cure;
  const ways: string[] = [];
  for (const it of cure.items ?? []) ways.push(byId(c.items, it).name);
  if (cure.rests) ways.push(`休む×${cure.rests}`);
  if (cure.afterCombat) ways.push('戦闘を1回終える');
  if (id === 'bleeding') ways.push('拠点で傷口を縛る');
  if (id === 'nightmare') ways.push('料理を食べる');
  return ways.join('／') || 'なし';
}

function conditionSum(s: RunState, c: Content, pick: (d: ConditionDef) => number | undefined): number {
  let total = 0;
  for (const cond of s.player.conditions) total += pick(byId(c.conditions, cond.id)) ?? 0;
  return total;
}

export function conditionCheckMod(s: RunState, c: Content, stat: Stat): number {
  return conditionSum(s, c, (d) => d.checkMods?.[stat]);
}
export function conditionHitMod(s: RunState, c: Content): number {
  return conditionSum(s, c, (d) => d.hitMod);
}
export function conditionFleeMod(s: RunState, c: Content): number {
  return conditionSum(s, c, (d) => d.fleeMod);
}
export function conditionDecodeMod(s: RunState, c: Content): number {
  return conditionSum(s, c, (d) => d.decodeMod);
}
export function conditionMoveMinutes(s: RunState, c: Content): number {
  return conditionSum(s, c, (d) => d.moveMinutes);
}

// ---------------------------------------------------------------- 所持品と素材

export function countItem(s: RunState, itemId: string): number {
  let n = 0;
  for (const e of s.inventory) if (e.itemId === itemId) n += e.qty;
  for (const e of [s.equipment.weapon, s.equipment.armor, s.equipment.accessory]) if (e?.itemId === itemId) n += e.qty;
  return n;
}

/** 一度しか手に入らない大事な物か（依頼の鍵になる物・依頼の報酬・仲間の遺品） */
export function isPrecious(def: ItemDef): boolean {
  return def.category === 'key' || !!def.noTrade;
}

/** まだ終わっていない依頼で使う物か（サブの報酬で本編の鍵になる物、謎を解く依頼で届ける物）。終わるまでは捨てられない */
export function neededForQuest(s: RunState, c: Content, itemId: string): boolean {
  return s.quests.some((q) => {
    if (q.done) return false;
    const def = byId(c.quests, q.questId);
    return def.sub?.rewardItemId === itemId || !!def.mystery?.truths.some((t) => t.itemId === itemId);
  });
}

/** 入れられた数を返す。入りきらない分は置いていく。大事な物だけは、いっぱいでも必ず持つ（取り直せないため） */
export function addItem(ctx: Ctx, itemId: string, qty: number): number {
  const { s, c } = ctx;
  const def = byId(c.items, itemId);
  let left = qty;
  for (const e of s.inventory) {
    if (left <= 0) break;
    if (e.itemId !== itemId) continue;
    const room = def.stackLimit - e.qty;
    const put = Math.min(room, left);
    e.qty += put;
    left -= put;
  }
  while (left > 0 && (s.inventory.length < INVENTORY_SLOTS || isPrecious(def))) {
    const put = Math.min(def.stackLimit, left);
    const entry: InvEntry = { itemId, qty: put };
    if (def.durability !== undefined) entry.durability = def.durability;
    s.inventory.push(entry);
    left -= put;
  }
  const added = qty - left;
  if (added > 0) ctx.changes.push(`${def.name} +${added}`);
  if (s.inventory.length > INVENTORY_SLOTS && added > 0 && isPrecious(def)) ctx.changes.push('持ち物がいっぱいだが、なんとか抱えた');
  if (left > 0) ctx.changes.push(`${def.name}は持ちきれず、置いていった`);
  return added;
}

export function canAddItem(s: RunState, c: Content, itemId: string): boolean {
  const def = byId(c.items, itemId);
  if (s.inventory.length < INVENTORY_SLOTS) return true;
  return s.inventory.some((e) => e.itemId === itemId && e.qty < def.stackLimit);
}

/** 所持品から取り除く。足りなければ何もせず false */
export function removeItem(ctx: Ctx, itemId: string, qty: number): boolean {
  const { s } = ctx;
  let have = 0;
  for (const e of s.inventory) if (e.itemId === itemId) have += e.qty;
  if (have < qty) return false;
  let left = qty;
  for (let i = s.inventory.length - 1; i >= 0 && left > 0; i--) {
    const e = s.inventory[i];
    if (!e || e.itemId !== itemId) continue;
    const take = Math.min(e.qty, left);
    e.qty -= take;
    left -= take;
    if (e.qty <= 0) s.inventory.splice(i, 1);
  }
  return true;
}

export function addMaterial(ctx: Ctx, materialId: string, qty: number): void {
  const { s, c } = ctx;
  const def = byId(c.materials, materialId);
  const have = s.materials[materialId] ?? 0;
  if (qty < 0) {
    s.materials[materialId] = Math.max(0, have + qty);
    return;
  }
  // 前の版のセーブでは、上限より多く持っていることがある。その分は減らさない
  const next = Math.max(have, Math.min(def.stackLimit, have + qty));
  s.materials[materialId] = next;
  const added = next - have;
  if (added > 0) ctx.changes.push(`${def.name} +${added}`);
  if (added < qty) ctx.changes.push(`${def.name}は素材袋に入りきらなかった`);
}

/** 作り方を覚える（イベント・仲間の加入）。もう知っていれば何もしない */
export function learnRecipe(ctx: Ctx, recipeId: string): void {
  const { s, c } = ctx;
  if (s.knownRecipes.includes(recipeId)) return;
  s.knownRecipes.push(recipeId);
  ctx.changes.push(`作り方を覚えた：${byId(c.recipes, recipeId).name}`);
}

/** 表の中身と、いまの出やすさ。断水で水が半分、燃料の枯渇などで見つかりにくくなった物も半分 */
export function lootWeights(s: RunState, c: Content, poolId: string): { value: LootPoolDef['entries'][number]; weight: number }[] {
  const waterHalf = s.worldChanges.some((id) => byId(c.worldChanges, id).effects.lootWaterHalf);
  const scarce = new Set(s.worldChanges.flatMap((id) => byId(c.worldChanges, id).effects.lootScarce ?? []));
  return byId(c.lootPools, poolId).entries.map((e) => ({
    value: e,
    weight: (waterHalf && e.id === 'water') || scarce.has(e.id) ? e.weight / 2 : e.weight,
  }));
}

export function rollLoot(ctx: Ctx, poolId: string): void {
  const { s, c, rng } = ctx;
  const entries = lootWeights(s, c, poolId);
  for (let i = 0; i < byId(c.lootPools, poolId).rolls; i++) {
    const e = rng.weighted(entries);
    if (!e) continue;
    if (e.kind === 'item') addItem(ctx, e.id, e.qty);
    else addMaterial(ctx, e.id, e.qty);
  }
}

/** エリアの危険度（崩壊で上がった分を足す） */
/** 気配が1減るまでの時間 */
export const NOISE_FADE_MINUTES = 180;

/** ふつうの敵に会う確率（％）：危険度1・気配1・絶望値の段階1ごと。上限つき */
export const ENCOUNTER = {
  explore: { risk: 10, noise: 6, despair: 3, max: 70 },
  move: { risk: 6, noise: 5, despair: 5, max: 70 },
  /** 影の前置きなしに襲われる割合 */
  noShade: 0.3,
};

/** 探索・移動で、ふつうの敵に会う確率（0〜1） */
export function encounterChance(s: RunState, c: Content, locId: string, how: 'explore' | 'move'): number {
  const x = ENCOUNTER[how];
  return Math.min(x.max, areaRisk(s, c, locId) * x.risk + (s.areaNoise[locId] ?? 0) * x.noise + despairStage(s.despair) * x.despair) / 100;
}

export function areaRisk(s: RunState, c: Content, locId: string): number {
  let risk = byId(c.locations, locId).risk;
  for (const id of s.worldChanges) {
    const eff = byId(c.worldChanges, id).effects;
    if (eff.riskUp && eff.riskUp.area === locId) risk += eff.riskUp.value;
    risk += eff.riskUpAll ?? 0;
  }
  return risk;
}

// ---------------------------------------------------------------- 判定（GDD v0.7 5.1：10面サイコロ＋能力値）

/** 目標値：ふつう11・難しい14・とても難しい17 */
export const TARGET = { normal: 11, hard: 14, extreme: 17 } as const;

/** 装備の上乗せを含めた能力値（上限10を超えることがある） */
export function effectiveStat(s: RunState, c: Content, stat: Stat): number {
  let v = s.player.stats[stat] ?? 5;
  for (const e of [s.equipment.weapon, s.equipment.armor, s.equipment.accessory]) {
    if (e) v += byId(c.items, e.itemId).statBonus?.[stat] ?? 0;
  }
  return v;
}

/** 動揺：精神力が10以下で判定−1、5以下で−2 */
export const SHAKEN_AT = [10, 5] as const;
export const shaken = (s: RunState): number => SHAKEN_AT.filter((x) => s.player.mind <= x).length;

/** 判定に足す値：能力値＋状態・疲労・夜・動揺の補正 */
export function checkMod(s: RunState, c: Content, stat: Stat): number {
  let mod = effectiveStat(s, c, stat);
  mod += conditionCheckMod(s, c, stat);
  mod -= s.player.fatigue;
  mod -= nightPenalty(s, c);
  mod -= shaken(s);
  mod += infectionCheckMod(s);
  for (const b of traitsOf(s, c, 'checkBonus')) if (b.stat === stat) mod += b.value;
  mod += companionCheckBonus(s, c, stat);
  return mod;
}

/** 出目＋補正 ≧ 目標値で成功、目標値−2以上で代償付き成功。出目1は必ず失敗 */
export function judgeRoll(roll: number, mod: number, target: number): CheckResult {
  if (roll === 1) return 'failure';
  const total = roll + mod;
  return total >= target ? 'success' : total >= target - 2 ? 'partial' : 'failure';
}

/** 10面サイコロを振って判定する */
export function rollCheck(ctx: Ctx, mod: number, target: number): { roll: number; total: number; result: CheckResult } {
  const roll = ctx.rng.int(1, 10);
  return { roll, total: roll + mod, result: judgeRoll(roll, mod, target) };
}

/** 成功（代償なし）する確率。出目1は必ず失敗なので最大90% */
export function chanceAtLeast(mod: number, target: number): number {
  let hit = 0;
  for (let r = 2; r <= 10; r++) if (r + mod >= target) hit++;
  return hit / 10;
}

/** 選択肢の横に出す成功率（%） */
export function chancePercent(mod: number, target: number): number {
  return Math.round(chanceAtLeast(mod, target) * 100);
}

// ---------------------------------------------------------------- 条件

export function evalCondition(s: RunState, c: Content, cond: Condition): boolean {
  switch (cond.type) {
    case 'despairRange':
      return s.despair >= cond.min && s.despair <= cond.max;
    case 'flag':
      return (s.flags[cond.key] ?? false) === cond.value;
    case 'hasItem':
      return countItem(s, cond.itemId) > 0 === (cond.value ?? true);
    case 'hasMaterial':
      return (s.materials[cond.materialId] ?? 0) > 0;
    case 'decoded':
      return s.decoded.includes(cond.enemyId);
    case 'trait':
      return traitEffects(s, c).some((t) => t.type === 'extraEvents' && t.tag === cond.tag);
    case 'night':
      return isNight(s.clock) === cond.value;
    case 'period':
      return cond.is.includes(periodOf(s.clock));
    case 'areaNoise':
      return (s.areaNoise[s.locationId] ?? 0) >= cond.min;
    case 'arrived':
      return cond.ids.some((id) => (s.arrivals ?? []).includes(id)) === cond.value;
    case 'worldChange':
      return s.worldChanges.includes(cond.id) === cond.value;
    case 'calamity':
      return s.calamityId === cond.id;
    case 'hasVehicleUpgrade':
      return s.vehicle.upgrades.includes(cond.id);
    case 'companionWith':
      return s.companions.some((x) => x.status === 'with' && (cond.id === undefined || x.id === cond.id)) === cond.value;
    case 'seatFree': {
      const used = s.companions.filter((x) => x.status === 'with' || x.status === 'bitten').length;
      return (used < byId(c.vehicles, s.vehicleId).seats) === cond.value;
    }
    case 'infected':
      return (s.player.infection !== null) === cond.value;
    case 'barricade':
      return s.base.barricade >= (cond.min ?? 0) && s.base.barricade <= (cond.max ?? 3);
    case 'hidden':
      return s.event?.hidden[cond.key] === cond.is;
    case 'eventSeen':
      return (s.eventCounts[cond.id] ?? 0) > 0 === cond.value;
    case 'questState': {
      const q = s.quests.find((x) => x.questId === cond.questId);
      return !!q && (cond.state === 'open' ? !q.done : q.endingId === cond.state);
    }
    case 'character':
      return s.player.characterId === cond.id;
    case 'truth':
      return truthOf(s, c, cond.questId)?.id === cond.id;
    case 'clue':
      return hasClue(s, cond.questId, cond.id) === cond.value;
    case 'clues':
      return cond.any.some((id) => hasClue(s, cond.questId, id)) === cond.value;
    case 'spot':
      return searchesLeft(s, c, cond.questId) > 0 && !hasClue(s, cond.questId, cond.id) && offeredSpots(s, c, cond.questId).includes(cond.id);
    case 'searchLeft':
      return searchesLeft(s, c, cond.questId) > 0 === cond.value;
  }
}

/** 種類として解読する：決まった手（正体）が分かる（手紙・イベント・初期特性） */
export function decode(ctx: Ctx, enemyId: string): void {
  const { s, c } = ctx;
  const def = byId(c.enemies, enemyId);
  if (!def.echo) return;
  s.echoKnown[enemyId] = def.echo.answer.fixed.length;
  if (s.decoded.includes(enemyId)) return;
  s.decoded.push(enemyId);
  ctx.changes.push(`残響を解読：${def.name}`);
}

/** この1体について分かっている手数（種類として知っている決まった手を含む） */
export function individualKnown(s: RunState, c: Content, e: EnemyState): number {
  const fixed = byId(c.enemies, e.enemyId).echo?.answer.fixed.length ?? 0;
  return Math.max(e.known, Math.min(s.echoKnown[e.enemyId] ?? 0, fixed));
}

/** 観察の成功：この1体の応え方を1手明かす。明かした手（options の番号）を返す。全部分かっていれば null */
export function revealStep(ctx: Ctx, e: EnemyState): number | null {
  const { s, c } = ctx;
  const ans = byId(c.enemies, e.enemyId).echo?.answer;
  if (!ans) return null;
  const k = individualKnown(s, c, e);
  if (k >= ans.length) return null;
  e.known = k + 1;
  if (k < ans.fixed.length) {
    s.echoKnown[e.enemyId] = Math.max(s.echoKnown[e.enemyId] ?? 0, k + 1);
    if ((s.echoKnown[e.enemyId] ?? 0) >= ans.fixed.length && !s.decoded.includes(e.enemyId)) s.decoded.push(e.enemyId);
  }
  return e.answer[k] ?? null;
}

// ---------------------------------------------------------------- 経験値とレベル（GDD v0.7 5.4）

/** レベルアップで上げられる能力値の上限（装備やバフでは超えられる） */
export const STAT_CAP = 10;
/** 1レベルに必要な経験値（一律） */
export const XP_PER_LEVEL = 100;
export const LEVEL_RECOVER = 5;

// 経験値は「戦闘の勝利」と「クエストの終了」だけで入る。
// 戦闘は倒した敵ごと（データの xp：ふつう5、ボス15）、クエストはクリアしたルートの xp（A50・B30・C20）。

export function gainXp(ctx: Ctx, amount: number): void {
  const p = ctx.s.player;
  if (amount <= 0) return;
  p.xp += amount;
  ctx.changes.push(`経験値 +${amount}`);
  while (p.xp >= p.level * XP_PER_LEVEL) {
    p.level++;
    p.pendingLevelUps++;
    ctx.changes.push(`レベルアップ！（Lv${p.level}）`);
  }
}

/** 次のレベルに必要な累計経験値 */
export function nextLevelXp(level: number): number {
  return level * XP_PER_LEVEL;
}

// ---------------------------------------------------------------- 勝敗

/** 敗北条件を確かめ、成立していれば結果を確定する。敗北なら true */
export function checkDefeat(ctx: Ctx): boolean {
  const { s } = ctx;
  if (s.outcome?.kind === 'defeat') return true;
  let endingId: string | null = null;
  if (s.player.hp <= 0) endingId = 'ED08';
  else if (s.player.mind <= 0) endingId = 'ED08M';
  else if (s.despair >= 100) endingId = 'ED06';
  else if ((s.player.infection ?? 0) >= 100) endingId = 'ED07';
  if (!endingId) return false;
  // 勝利と同時に成立した場合も、敗北を優先する（GDD 2.3）
  const route = ctx.c.escapeRoutes.find((r) => r.eventId === s.event?.eventId);
  s.outcome = { kind: 'defeat', endingId, ...(route ? { routeId: route.id } : {}) };
  s.phase = 'result';
  return true;
}
