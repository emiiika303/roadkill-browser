/**
 * 自動周回シミュレーション（GDD 20.2）。本体と同じエンジンを使う。
 * 「今できる操作」を列挙し、方針に従って選び続ける。
 */
import { ACTION_DEFS, actionAp, apMax, bossGuarded, canReserve, talkReady, weaponRange } from '../core/combat';
import { byId } from '../core/content';
import { presentCompanions } from '../core/companions';
import { availableQuestStages, type Carry, canBaseAction, canCraft, canRepair, canRest, choiceAvailable, choiceCheckMod, escapeRoutes, newRun, step, traitOffer, travelCost, visibleChoices } from '../core/engine';
import { activeLead, openLeads } from '../core/leads';
import { carryOf, emptyMeta, type MetaState, mergeRun } from '../core/meta';
import { truthOf } from '../core/mystery';
import { Rng } from '../core/rng';
import { buyCheck, canEnterShop, shopPrice, shopStock, tradeable } from '../core/shop';
import { checkTarget } from '../core/raid';
import { activeMeal, chancePercent, checkMod, countItem, individualKnown, isNight, maxHp } from '../core/rules';
import type { ChoiceDef, CombatAction, CombatActionId, Command, Content, RunState, Stat } from '../core/types';

export type Policy = 'random' | 'quest' | 'questSub';

/** 戦い方：mix＝読めそうなら残響を使う（ふつう）、hit＝殴るだけ（観察も残響も使わない）、echo＝いつも観察から始めて残響で止める */
export type Style = 'mix' | 'hit' | 'echo';

/** 戦闘で1ラウンド分の行動を組み立てる（単純な方針） */
export function planRound(s: RunState, c: Content, rng: Rng, style: Style = 'mix'): CombatAction[] {
  const cs = s.combat;
  if (!cs) return [];
  const queue: CombatAction[] = [];
  const living = cs.enemies.filter((e) => !e.dead);
  const target = living.find((e) => e.intent !== 'stunned') ?? living[0];
  const known = (uid: number): boolean => {
    const e = cs.enemies.find((x) => x.uid === uid);
    return !!e && individualKnown(s, c, e) >= e.answer.length;
  };
  const tryAdd = (action: CombatActionId): boolean => {
    const a: CombatAction = ACTION_DEFS[action].needsTarget && target ? { action, target: target.uid } : { action };
    if (action === 'answer' && target) a.sequence = target.answer.slice();
    if (canReserve(s, c, queue, a).ok) {
      queue.push(a);
      return true;
    }
    return false;
  };
  const ap = apMax(s, c);
  const decodeGood = (uid: number): boolean => {
    const e = cs.enemies.find((x) => x.uid === uid);
    if (!e) return false;
    const echo = byId(c.enemies, e.enemyId).echo;
    if (!echo) return false;
    const need = echo.decodeDifficulty - checkMod(s, c, 'PER');
    return Array.from({ length: 9 }, (_, i) => i + 2).filter((r) => r >= need).length / 10 >= 0.4;
  };
  // 人間には、説得が通りそうなら話しかける（成功率40%以上）
  const talkGood = (uid: number): boolean => {
    const e = cs.enemies.find((x) => x.uid === uid);
    const h = e ? byId(c.enemies, e.enemyId).human : undefined;
    if (!e || !h || !talkReady(c, e)) return false;
    const need = h.talkDifficulty - checkMod(s, c, 'CHA');
    return Array.from({ length: 9 }, (_, i) => i + 2).filter((r) => r >= need).length / 10 >= 0.4;
  };
  // 突き飛ばしは成功しやすいときだけ（筋力＋長柄の補正が7以上＝成功率50%以上）
  const w = s.equipment.weapon ? byId(c.items, s.equipment.weapon.itemId).weapon : undefined;
  const pushGood = checkMod(s, c, 'STR') + (w?.pushBonus ?? 0) * 2 >= 7;
  if (s.player.hp <= 6 && !cs.bossFight && tryAdd('flee')) return queue;
  // 噛みつき・掴みの予兆が2体以上なら、構えてから1回だけ攻撃する
  const threats = living.filter((e) => e.intent === 'bite' || e.intent === 'grab').length;
  if (threats >= 2 && !cs.restrained && tryAdd('guard')) {
    tryAdd('attack');
    return queue;
  }
  // 雑魚が増えてきたら、ボス戦でなければ逃げる
  if (!cs.bossFight && living.length >= 3 && tryAdd('flee')) return queue;
  // 仲間に頼む（P4）：手当ては体力が減ったとき、攻撃・大声は噛みつき・掴みの予兆が出ている相手に。恐怖が高すぎる仲間には頼まない
  for (const st of s.companions.filter((x) => x.status === 'with' && x.fear < 55)) {
    const req = byId(c.companions, st.id).request;
    if (!req) continue;
    const eff = req.effect;
    const want = eff.type === 'heal' ? s.player.hp <= 12 : !!target && (target.intent === 'bite' || target.intent === 'grab');
    if (!want) continue;
    const a: CombatAction = eff.type === 'heal' || !target ? { action: 'ask', companionId: st.id } : { action: 'ask', target: target.uid, companionId: st.id };
    if (canReserve(s, c, queue, a).ok) queue.push(a);
  }
  const mid = (strong: boolean): number => weaponRange(s, c, strong).reduce((a, b) => a + b, 0) / 2;
  // 重い武器：ふつうの攻撃では倒しきれず、強攻撃なら倒せる相手には、狙ってから強攻撃（P4）
  if (w?.weight === 'heavy' && target && !cs.restrained && target.hp > mid(false) && target.hp <= mid(true)) {
    tryAdd('aim');
    if (tryAdd('strong')) return queue;
  }
  // 動いている主には攻撃が深く入らないので、押せるなら突き飛ばしてから殴る（「殴るだけ」以外）
  if (style !== 'hit' && target && bossGuarded(c, target) && !known(target.uid) && pushGood && !cs.restrained && actionAp(s, c, 'push') + actionAp(s, c, 'attack') <= ap) tryAdd('push');
  for (let guard = 0; guard < 6 && queue.reduce((n, a) => n + actionAp(s, c, a.action), 0) < ap; guard++) {
    if (cs.restrained && tryAdd('shake')) continue;
    if (style !== 'hit' && target && known(target.uid) && target.intent !== 'stunned' && tryAdd('answer')) continue;
    if (target && (target.intent === 'bite' || target.intent === 'grab') && target.hp > 4 && pushGood && rng.next() < 0.5 && tryAdd('push')) continue;
    if (s.player.hp <= 8 && (tryAdd('heal') || eatInFight(s, c, queue))) continue;
    // 火炎瓶は、敵が2体以上いるときに投げる（屋内では投げられない）
    if (cs.enemies.filter((e) => !e.dead).length >= 2 && tryAdd('throw')) continue;
    if (target && talkGood(target.uid) && tryAdd('talk')) continue;
    // 感覚が高ければ、まず観察して応え方を探る（読めそうなら優先する）
    if (style !== 'hit' && target && !known(target.uid) && (style === 'echo' || decodeGood(target.uid) || rng.next() < 0.3) && tryAdd('observe')) continue;
    if (tryAdd('attack')) continue;
    if (tryAdd('aim')) continue;
    if (tryAdd('guard')) continue;
    break;
  }
  return queue;
}

export function legalCommands(s: RunState, c: Content, rng: Rng, policy: Policy, style: Style = 'mix'): Command[] {
  switch (s.phase) {
    case 'prologue':
      return [{ type: 'begin' }];
    case 'notice':
      return [{ type: 'ackNotice' }];
    case 'event': {
      if (s.event?.result) return [{ type: 'continue' }];
      return visibleChoices(s, c)
        .filter((ch) => choiceAvailable(s, c, ch))
        .map((ch) => ({ type: 'choose' as const, choiceId: ch.id }));
    }
    case 'combat': {
      if (s.combat?.over) return [{ type: 'continue' }];
      return [{ type: 'combatExecute', actions: planRound(s, c, rng, style) }];
    }
    case 'hub': {
      if (s.player.pendingLevelUps > 0) return [levelChoice(s, c)];
      if (policy !== 'random') {
        // 時間のかからないこと：感染していれば抑制薬、仲間と話す
        const sup = suppressCommand(s);
        if (sup) return [sup];
        const talkTo = presentCompanions(s).find((x) => !x.talked);
        if (talkTo) return [{ type: 'talk', companionId: talkTo.id }];
      }
      const out: Command[] = [];
      for (const x of presentCompanions(s)) out.push({ type: 'talk', companionId: x.id });
      for (const to of reachable(s, c)) out.push({ type: 'travel', to });
      for (const st of availableQuestStages(s, c)) out.push({ type: 'questDepart', questId: st.questId, stageId: st.stage.id });
      const sleep = canRest(s, c).ok;
      if (sleep && (s.player.hp < 12 || s.player.mind < 10)) out.push({ type: 'rest' });
      if (canBaseAction(s, c, 'tend').ok) out.push({ type: 'baseAction', action: 'tend' });
      for (const r of s.knownRecipes) if (canCraft(s, c, r).ok && simCraftOk(s, c, r)) out.push({ type: 'craft', recipeId: r });
      if (canRepair(s, c).ok) out.push({ type: 'repair' });
      const routes = escapeRoutes(s, c).filter((r) => r.open);
      if (s.vehicle.repaired) for (const r of routes) out.push({ type: 'escape', routeId: r.route.id });
      if (policy !== 'random') {
        // 備える：武器がなければ装備・制作、傷んでいれば休む
        // 装身具は、空いていれば着ける
        const acc = s.equipment.accessory ? -1 : s.inventory.findIndex((e) => byId(c.items, e.itemId).category === 'accessory');
        if (acc >= 0) return [{ type: 'equip', index: acc }];
        const idx = s.inventory.findIndex((e) => byId(c.items, e.itemId).category === 'weapon' || (byId(c.items, e.itemId).category === 'armor' && !s.equipment.armor));
        if (idx >= 0 && (!s.equipment.weapon || byId(c.items, s.inventory[idx]!.itemId).category === 'armor')) return [{ type: 'equip', index: idx }];
        const tool = toolCommand(s, c);
        if (tool) return [tool];
        const crafts = out.filter((x) => x.type === 'craft' && !byId(c.recipes, x.recipeId).kitchen);
        if (crafts.length && s.despair < 60) return [crafts[0]!];
        // 崩壊末期の襲撃に備えて、バリケードを補強しておく
        if (s.despair >= 55 && s.base.barricade < 2 && canBaseAction(s, c, 'barricade').ok) return [{ type: 'baseAction', action: 'barricade' }];
        // 失血は、まず止める（止めないと休めない）
        if (canBaseAction(s, c, 'tend').ok) return [{ type: 'baseAction', action: 'tend' }];
        const meal = mealCommand(s, c);
        if (meal) return [meal];
        if (canBaseAction(s, c, 'bath').ok && s.player.mind < 16) return [{ type: 'baseAction', action: 'bath' }];
        if (sleep && (s.player.hp < 14 || s.player.mind < 10)) return [{ type: 'rest' }];
        // 疲れがたまると判定が下がる。料理では疲れは取れないので、出かける前に休む
        if (sleep && s.player.fatigue >= 1 && s.despair < 85 && !s.vehicle.repaired) return [{ type: 'rest' }];
        const packed = buffMealCommand(s, c);
        if (packed) return [packed];
        // クエストの主に挑む前は、体力を満タン近くまで戻す
        // 依頼は途中で戻れずにボスまで続くことがあるので、出発前は満タン近くまで戻す
        if (sleep && s.player.hp < maxHp(s, c) - 3 && s.despair < 85 && !s.vehicle.repaired) return [{ type: 'rest' }];
        if (canRepair(s, c).ok) return [{ type: 'repair' }];
        if (s.vehicle.repaired) {
          const best = routes.find((r) => !r.danger) ?? routes[0];
          if (best) return [{ type: 'escape', routeId: best.route.id }];
        }
        // 見つけた活路がなければ、「？」の印のある近い場所を探す。素材が足りないうちの探索も、できれば「？」の場所で
        const stages = availableQuestStages(s, c);
        const search = searchArea(s, c);
        if (search && !stages.some((st) => !st.sub && !st.side)) return [{ type: 'travel', to: search }];
        if (s.stats.explores < exploreBudget(s)) return [{ type: 'travel', to: search ?? stages[0]?.stage.area ?? 'residential' }];
        // 進めかけのクエストを優先する
        const ordered = [...stages].sort((a, b) => questProgress(s, b.questId) - questProgress(s, a.questId));
        const sub = ordered.find((st) => st.sub);
        if (policy === 'questSub' && sub) return [{ type: 'questDepart', questId: sub.questId, stageId: sub.stage.id }];
        // 謎を解く依頼：届けるものがある場所へ寄ってから、本編の続きへ
        const lead = policy === 'questSub' ? ordered.find((st) => st.side && truthOf(s, c, st.questId)?.stageId === st.stage.id) : undefined;
        if (lead) return [{ type: 'questDepart', questId: lead.questId, stageId: lead.stage.id }];
        const main = ordered.find((st) => !st.sub && !st.side);
        if (main) return [{ type: 'questDepart', questId: main.questId, stageId: main.stage.id }];
      }
      return out;
    }
    case 'area': {
      if (s.player.pendingLevelUps > 0) return [levelChoice(s, c)];
      if (policy !== 'random') {
        const sup = suppressCommand(s);
        if (sup) return [sup];
      }
      if (s.shop.inside) {
        if (policy !== 'random') return [shopPlan(s, c) ?? { type: 'shop', action: 'leave' }];
        return shopCommands(s, c);
      }
      const out: Command[] = [{ type: 'explore' }];
      for (const to of reachable(s, c)) out.push({ type: 'travel', to });
      if (canEnterShop(s, c)) out.push({ type: 'shop', action: 'enter' });
      if (policy !== 'random') {
        // 店：余った物があるか、欲しい物を買えそうなら寄る（P4）
        if (canEnterShop(s, c) && shopWorthVisit(s, c)) return [{ type: 'shop', action: 'enter' }];
        if (s.player.hp < 12) return [{ type: 'travel', to: 'base' }];
        // ここに「？」があって、ほかに進める活路がなければ、見つかるまで探す
        const searching = !!activeLead(s, c, s.locationId) && !availableQuestStages(s, c).some((st) => !st.sub && !st.side);
        if (!searching && s.stats.explores >= exploreBudget(s)) return [{ type: 'travel', to: 'base' }];
        return [{ type: 'explore' }];
      }
      return out;
    }
    case 'result':
      return [];
  }
}

// ---------------------------------------------------------------- 物々交換の店（P4）

/** 渡してよい余り物：同じ素材の4つ目から。武器・防具は、装備のほかに予備を1つ残して、それより多い分 */
function surplus(s: RunState, c: Content): Command | null {
  for (const m of c.materials) if ((s.materials[m.id] ?? 0) > 3) return { type: 'shopSell', kind: 'material', id: m.id };
  for (const cat of ['weapon', 'armor'] as const) {
    const spares = s.inventory.map((e, i) => ({ e, i })).filter(({ e }) => byId(c.items, e.itemId).category === cat && tradeable(c, { kind: 'item', id: e.itemId }));
    const worst = spares.sort((a, b) => (a.e.durability ?? 0) - (b.e.durability ?? 0))[0];
    if (spares.length >= 2 && worst) return { type: 'shopSell', kind: 'item', index: worst.i };
  }
  return null;
}

/** 欲しい品物：抑制薬、治療品（2つ未満なら）、食べ物（2つ未満なら） */
function wantSlot(s: RunState, c: Content): number | null {
  const count = (cat: string): number => s.inventory.filter((e) => byId(c.items, e.itemId).category === cat).reduce((n, e) => n + e.qty, 0);
  for (const g of shopStock(s, c)) {
    if (g.ref.kind !== 'item') continue;
    const def = byId(c.items, g.ref.id);
    const want = g.ref.id === 'm_suppressant' || (def.category === 'medical' && count('medical') < 2) || (def.category === 'food' && count('food') < 2);
    if (want && buyCheck(s, c, g.slot).ok) return g.slot;
  }
  return null;
}

function shopWorthVisit(s: RunState, c: Content): boolean {
  if (surplus(s, c)) return true;
  const affordable = shopStock(s, c).some((g) => shopPrice(s, c, g.ref) <= s.shop.credit);
  return affordable && wantSlot({ ...s, shop: { ...s.shop, inside: true } }, c) !== null;
}

function shopPlan(s: RunState, c: Content): Command | null {
  const sellCmd = surplus(s, c);
  if (sellCmd) return sellCmd;
  const slot = wantSlot(s, c);
  return slot !== null ? { type: 'shopBuy', slot } : null;
}

/** 乱暴な方針：店の中でできることを全部並べる */
function shopCommands(s: RunState, c: Content): Command[] {
  const out: Command[] = [{ type: 'shop', action: 'leave' }];
  s.inventory.forEach((e, i) => {
    if (tradeable(c, { kind: 'item', id: e.itemId })) out.push({ type: 'shopSell', kind: 'item', index: i });
  });
  for (const m of c.materials) if ((s.materials[m.id] ?? 0) > 0) out.push({ type: 'shopSell', kind: 'material', id: m.id });
  for (const g of shopStock(s, c)) if (buyCheck(s, c, g.slot).ok) out.push({ type: 'shopBuy', slot: g.slot });
  return out;
}

/** 新しいレシピ（P4後半⑤）の作りすぎを防ぐ：道具と料理は少しだけ持つ */
function simCraftOk(s: RunState, c: Content, recipeId: string): boolean {
  const r = byId(c.recipes, recipeId);
  if (r.kitchen) return countItem(s, r.resultItemId) < 2;
  const cat = byId(c.items, r.resultItemId).category;
  if (cat === 'throw' || cat === 'tool') return countItem(s, r.resultItemId) < 2;
  return true;
}

/** 戦闘中：体力の戻る料理を1つ食べる（同じターンに1つまで） */
function eatInFight(s: RunState, c: Content, queue: CombatAction[]): boolean {
  if (queue.some((a) => a.action === 'eat')) return false;
  const best = s.inventory.map((e) => byId(c.items, e.itemId)).filter((d) => d.dish && !d.use?.meal && d.use?.hp).sort((a, b) => (b.use?.hp ?? 0) - (a.use?.hp ?? 0))[0];
  const a: CombatAction | null = best ? { action: 'eat', itemId: best.id } : null;
  if (!a || !canReserve(s, c, queue, a).ok) return false;
  queue.push(a);
  return true;
}

/** 拠点での食事：減った分に見合う料理があれば食べる。なければ作る（休むより時間も絶望値も少なくてすむ） */
function mealCommand(s: RunState, c: Content): Command | null {
  const p = s.player;
  const lost = { hp: maxHp(s, c) - p.hp, mind: p.mindMax - p.mind };
  const fits = (id: string): boolean => {
    const u = byId(c.items, id).use;
    if (u?.meal) return false;
    return (u?.hp ?? 0) <= lost.hp && (u?.mind ?? 0) <= lost.mind && (lost.hp >= 3 || lost.mind >= 6);
  };
  const idx = s.inventory.findIndex((e) => byId(c.items, e.itemId).dish && fits(e.itemId));
  if (idx >= 0) return { type: 'useItem', index: idx };
  const cook = ['r_hot_meal', 'r_onigiri', 'r_tea'].find((id) => canCraft(s, c, id).ok && fits(byId(c.recipes, id).resultItemId));
  return cook ? { type: 'craft', recipeId: cook } : null;
}

/** 出かける前の食事：しばらく効く料理が切れていたら、食べるか作る（GDD C97） */
function buffMealCommand(s: RunState, c: Content): Command | null {
  if (s.despair >= 85 || activeMeal(s, c)) return null;
  const idx = s.inventory.findIndex((e) => byId(c.items, e.itemId).use?.meal);
  if (idx >= 0) return { type: 'useItem', index: idx };
  const cook = ['r_zosui', 'r_bento', 'r_miso', 'r_curry'].find((id) => canCraft(s, c, id).ok);
  return cook ? { type: 'craft', recipeId: cook } : null;
}

/** 補修キットは武器が傷んだら、ランタンは夜に明かりがなければ使う */
function toolCommand(s: RunState, c: Content): Command | null {
  const w = s.equipment.weapon;
  const max = w ? byId(c.items, w.itemId).durability : undefined;
  const repair = s.inventory.findIndex((e) => byId(c.items, e.itemId).use?.repairWeapon);
  if (repair >= 0 && w && max !== undefined && (w.durability ?? max) <= max / 3) return { type: 'useItem', index: repair };
  const lamp = s.inventory.findIndex((e) => byId(c.items, e.itemId).use?.light);
  if (lamp >= 0 && isNight(s.clock) && (s.player.lightUntil ?? 0) <= s.clock) return { type: 'useItem', index: lamp };
  return null;
}

/** 感染していて、抑制薬が効いていなければ使う */
function suppressCommand(s: RunState): Command | null {
  if (s.player.infection === null || s.player.suppressedUntil > s.clock) return null;
  const idx = s.inventory.findIndex((e) => e.itemId === 'm_suppressant');
  return idx >= 0 ? { type: 'useItem', index: idx } : null;
}

/** 探索の回数の目安（素材集め）。多すぎると絶望値が足りなくなる */
export const EXPLORE_PLAN = { base: 2, perPart: 1 };
function exploreBudget(s: RunState): number {
  return EXPLORE_PLAN.base + s.parts.length * EXPLORE_PLAN.perPart;
}

/** まだ見つけていない活路のある場所（地図の「？」）のうち、いちばん近い所 */
function searchArea(s: RunState, c: Content): string | null {
  const areas = openLeads(s).map((q) => byId(c.quests, q.questId).area);
  const far = (id: string): number => travelCost(s, c, id)?.minutes ?? 0;
  return areas.sort((a, b) => far(a) - far(b))[0] ?? null;
}

/** クエストの進み具合（始めたものを先に終わらせる） */
function questProgress(s: RunState, questId: string): number {
  const q = s.quests.find((x) => x.questId === questId);
  if (!q) return 0;
  return (q.sub !== 'hidden' ? 1 : 0) + (q.stageId && !/1$/.test(q.stageId) ? 2 : 0);
}

const SIM_TRAITS = ['lt_tough', 'lt_steady_aim', 'lt_takuya_tools', 'lt_nanami_triage', 'lt_quick_feet', 'lt_aoi_grapple', 'lt_first_aid', 'lt_nerve'];

function levelChoice(s: RunState, c: Content): Command {
  if (s.player.hp < 10) return { type: 'levelUp', choice: 'hp' };
  // 戦いに効く特性が候補にあれば取る（2つまで）。なければ能力値
  const offer = traitOffer(s, c);
  const pick = SIM_TRAITS.find((id) => offer.some((x) => x.id === id));
  if (pick && s.player.levelTraits.length < 2) return { type: 'levelUp', choice: 'trait', traitId: pick };
  const order: Stat[] = ['PER', 'STR', 'AGI'];
  const stat = order.find((x) => s.player.stats[x] < 8);
  return { type: 'levelUp', choice: stat ?? 'hp' };
}

function reachable(s: RunState, c: Content): string[] {
  return c.locations.filter((l) => l.id !== s.locationId && travelCost(s, c, l.id)).map((l) => l.id);
}


/** 問題のある方針（選択肢）を除いて、プレイヤーらしく選ぶ */
export function pickCommand(s: RunState, c: Content, cmds: Command[], rng: Rng, policy: Policy): Command | undefined {
  if (s.phase === 'event' && policy !== 'random') {
    const choices = cmds.filter((x): x is Extract<Command, { type: 'choose' }> => x.type === 'choose');
    const byId = (id: string): ChoiceDef | undefined => visibleChoices(s, c).find((ch) => ch.id === id);
    const qs = s.quests.find((x) => x.questId === s.currentQuestId);
    const ev = s.event ? c.events.find((e) => e.id === s.event?.eventId) : undefined;
    const q = qs ? c.quests.find((x) => x.id === qs.questId) : undefined;
    // 活路が見つかったら、体力があればそのまま向かう
    if (ev?.kind === 'call' && choices.length) return choices.find((x) => x.choiceId === (s.player.hp >= 14 ? 'go' : 'remember'));
    // 拠点の襲撃：成功率がいちばん高い、戦わない道を選ぶ。半分もなければ戦う
    if (ev?.raid && choices.length) {
      const chance = (id: string): number => {
        const ch = byId(id);
        return ch?.check ? chancePercent(choiceCheckMod(s, c, ch), checkTarget(s, c, ch)) : 45;
      };
      return choices.reduce((a, b) => (chance(b.choiceId) > chance(a.choiceId) ? b : a));
    }
    const inMain = !!q && !!ev && q.stages.some((st) => st.eventId === ev.id);
    // 謎を解く依頼：questSub は、調べて、届けるものを持って、真相を答える。quest は、調べずに主と戦う
    if (q?.mystery && inMain) {
      const t = truthOf(s, c, q.id);
      const ready = !!t && countItem(s, t.itemId) > 0;
      const order = policy === 'questSub' ? ['backdoor', 'enter', 'look', ...q.mystery.alwaysSpots, 'more', 'go', 'think', ...(ready && t ? [t.answer] : ['unsure'])] : ['fight', 'straight', 'belt'];
      const pick = order.map((id) => choices.find((x) => x.choiceId === id)).find((x) => x);
      if (pick) return pick;
    }
    // サブを先に：サブが進行中なら、本編の場面はいったん離れる
    if (policy === 'questSub' && qs?.sub === 'active' && inMain) {
      const leave = choices.find((x) => x.choiceId === 'leave');
      if (leave) return leave;
    }
    // 鍵付きの選択肢（最良の結果）が使えるなら、それを選ぶ
    const lockedOk = choices.find((x) => byId(x.choiceId)?.kind === 'locked');
    if (lockedOk) return lockedOk;
    // サブを探す方針では、見つけるための選択肢（表示条件つき）を選ぶ
    if (policy === 'questSub') {
      const discover = choices.find((x) => (byId(x.choiceId)?.visibleIf ?? []).length > 0);
      if (discover) return discover;
    }
    // 依頼の場面では、得意な判定（かろうじて成功を含めて60%以上）を選ぶ
    if (inMain) {
      const good = choices.find((x) => {
        const ch = byId(x.choiceId);
        if (ch?.kind !== 'check' || !ch.check) return false;
        const need = ch.check.difficulty - 2 - checkMod(s, c, ch.check.stat);
        const p = Array.from({ length: 9 }, (_, i) => i + 2).filter((r) => r >= need).length / 10;
        return p >= 0.6;
      });
      if (good) return good;
    }
    const prefer = choices.filter((x) => !['leave', 'detour', 'pass', 'back', 'give', 'down', 'hide', 'around', 'close', 'ask'].includes(x.choiceId));
    if (prefer.length) return prefer[rng.int(0, prefer.length - 1)];
  }
  return cmds[rng.int(0, cmds.length - 1)];
}

export interface SimResult {
  seed: number;
  outcome: 'clear' | 'defeat' | 'stuck' | 'timeout' | 'error';
  endingId?: string;
  /** 集めた部品の数と、各クエストの結末（normal/special/cost の頭文字） */
  parts?: number;
  questEndings?: string;
  steps: number;
  despair: number;
  error?: string;
  /** 感染したか、仲間の数（加わった・脱出時に同行）、見つけた断片 */
  infected?: boolean;
  recruited?: number;
  companionsAtEnd?: number;
  fragments?: number;
  /** 最後の状態（周回の記録をまとめるため） */
  final?: RunState;
}

export function simulate(c: Content, seed: number, policy: Policy, characterId = 'aoi', traitSetId = 'aoi_a', maxSteps = 3000, carry?: Carry, style: Style = 'mix'): SimResult {
  let s = newRun(c, characterId, traitSetId, seed, carry);
  const rng = new Rng(seed ^ 0x9e3779b9);
  for (let i = 0; i < maxSteps; i++) {
    if (s.phase === 'result') {
      const base: SimResult = { seed, outcome: s.outcome?.kind ?? 'stuck', steps: i, despair: s.despair };
      if (s.outcome?.endingId) base.endingId = s.outcome.endingId;
      base.parts = s.parts.length;
      base.questEndings = s.quests.map((q) => q.endingId ?? '-').join(',');
      base.infected = s.player.infection !== null;
      base.recruited = s.companions.length;
      base.companionsAtEnd = presentCompanions(s).length;
      base.fragments = s.fragments.length;
      base.final = s;
      return base;
    }
    const cmds = legalCommands(s, c, rng, policy, style);
    const cmd = pickCommand(s, c, cmds, rng, policy);
    if (!cmd) return { seed, outcome: 'stuck', steps: i, despair: s.despair };
    try {
      s = step(s, cmd, c);
    } catch (e) {
      return { seed, outcome: 'error', steps: i, despair: s.despair, error: `${(e as Error).message} @${s.phase} ${JSON.stringify(cmd)}` };
    }
  }
  return { seed, outcome: 'timeout', steps: maxSteps, despair: s.despair };
}

/** 周回：記録を引き継ぎながら n 回遊ぶ。記者が解放されたラン（1始まり）と、記録者（ED05）に届いたランを返す */
export function simulateCampaign(c: Content, seed: number, runs: number, policy: Policy = 'questSub'): { meta: MetaState; unlockedAt: number | null; trueEndAt: number | null } {
  let meta = emptyMeta();
  let unlockedAt: number | null = null;
  let trueEndAt: number | null = null;
  const chars = c.characters.filter((ch) => !ch.unlock).flatMap((ch) => ch.traitSets.map((t) => [ch.id, t.id] as const));
  for (let i = 0; i < runs; i++) {
    const [ch, set] = chars[(seed + i) % chars.length]!;
    const r = simulate(c, seed * 1000 + i, policy, ch, set, 8000, carryOf(meta));
    if (!r.final) continue;
    const m = mergeRun(meta, r.final, c);
    meta = m.meta;
    if (unlockedAt === null && m.newlyUnlocked.length) unlockedAt = i + 1;
    if (trueEndAt === null && r.endingId === 'ED05') trueEndAt = i + 1;
  }
  return { meta, unlockedAt, trueEndAt };
}
