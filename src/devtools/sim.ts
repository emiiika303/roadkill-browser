/**
 * 自動周回シミュレーション（GDD 20.2）。本体と同じエンジンを使う。
 * 「今できる操作」を列挙し、方針に従って選び続ける。
 */
import { ACTION_DEFS, apMax, canReserve } from '../core/combat';
import { byId } from '../core/content';
import { availableQuestStages, canBaseAction, canCraft, travelCost, choiceAvailable, newRun, step, visibleChoices } from '../core/engine';
import { Rng } from '../core/rng';
import { individualKnown } from '../core/rules';
import type { CombatAction, CombatActionId, Command, Content, RunState, Stat } from '../core/types';

export type Policy = 'random' | 'quest' | 'questSub';

/** 戦闘で1ラウンド分の行動を組み立てる（単純な方針） */
export function planRound(s: RunState, c: Content, rng: Rng): CombatAction[] {
  const cs = s.combat;
  if (!cs) return [];
  const queue: CombatAction[] = [];
  const living = cs.enemies.filter((e) => !e.dead);
  const target = living.find((e) => e.distance === 'contact') ?? living[0];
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
  if (s.player.hp <= 6 && !cs.bossFight && tryAdd('flee')) return queue;
  for (let guard = 0; guard < 6 && queue.reduce((n, a) => n + ACTION_DEFS[a.action].ap, 0) < ap; guard++) {
    if (cs.restrained && tryAdd('shake')) continue;
    if (target && known(target.uid) && target.intent !== 'stunned' && tryAdd('answer')) continue;
    if (target && (target.intent === 'bite' || target.intent === 'grab') && target.hp > 4 && rng.next() < 0.5 && tryAdd('push')) continue;
    if (s.player.hp <= 8 && tryAdd('heal')) continue;
    if (target && !known(target.uid) && rng.next() < 0.3 && tryAdd('observe')) continue;
    if (tryAdd('attack')) continue;
    if (tryAdd('aim')) continue;
    if (tryAdd('guard')) continue;
    break;
  }
  return queue;
}

export function legalCommands(s: RunState, c: Content, rng: Rng, policy: Policy): Command[] {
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
      return [{ type: 'combatExecute', actions: planRound(s, c, rng) }];
    }
    case 'hub': {
      if (s.player.pendingLevelUps > 0) return [levelChoice(s)];
      const out: Command[] = [];
      for (const to of reachable(s, c)) out.push({ type: 'travel', to });
      for (const st of availableQuestStages(s, c)) out.push({ type: 'questDepart', stageId: st.id });
      if (s.player.hp < 12 || s.player.mind < 10) out.push({ type: 'rest' });
      for (const r of s.knownRecipes) if (canCraft(s, c, r).ok) out.push({ type: 'craft', recipeId: r });
      if (policy !== 'random') {
        // 備える：武器がなければ装備・制作、傷んでいれば休む
        const idx = s.inventory.findIndex((e) => byId(c.items, e.itemId).category === 'weapon' || (byId(c.items, e.itemId).category === 'armor' && !s.equipment.armor));
        if (idx >= 0 && (!s.equipment.weapon || byId(c.items, s.inventory[idx]!.itemId).category === 'armor')) return [{ type: 'equip', index: idx }];
        const crafts = out.filter((x) => x.type === 'craft');
        if (crafts.length && s.despair < 50) return [crafts[0]!];
        if (canBaseAction(s, c, 'cook').ok && s.player.hp < 18) return [{ type: 'baseAction', action: 'cook' }];
        if (canBaseAction(s, c, 'bath').ok && s.player.mind < 16) return [{ type: 'baseAction', action: 'bath' }];
        if (s.player.hp < 14 || s.player.mind < 10) return [{ type: 'rest' }];
        // まず何度か探索して素材を集めてから、依頼に向かう
        if (s.stats.explores < 4) return [{ type: 'travel', to: 'residential' }];
        const stages = availableQuestStages(s, c);
        const sub = stages.find((st) => st.id.startsWith('s'));
        if (policy === 'questSub' && sub) return [{ type: 'questDepart', stageId: sub.id }];
        const main = stages.find((st) => !st.id.startsWith('s'));
        if (main) return [{ type: 'questDepart', stageId: main.id }];
      }
      return out;
    }
    case 'area': {
      if (s.player.pendingLevelUps > 0) return [levelChoice(s)];
      const out: Command[] = [{ type: 'explore', careful: false }, { type: 'explore', careful: true }];
      for (const to of reachable(s, c)) out.push({ type: 'travel', to });
      if (policy !== 'random') {
        if (s.player.hp < 12 || s.stats.explores >= 4) return [{ type: 'travel', to: 'base' }];
        return [{ type: 'explore', careful: true }];
      }
      return out;
    }
    case 'result':
      return [];
  }
}

function levelChoice(s: RunState): Command {
  if (s.player.hp < 10) return { type: 'levelUp', choice: 'hp' };
  const order: Stat[] = ['PER', 'STR', 'AGI'];
  const stat = order.find((x) => s.player.stats[x] < 5);
  return { type: 'levelUp', choice: stat ?? 'hp' };
}

function reachable(s: RunState, c: Content): string[] {
  return c.locations.filter((l) => l.id !== s.locationId && travelCost(s, c, l.id)).map((l) => l.id);
}


/** 問題のある方針（選択肢）を除いて、プレイヤーらしく選ぶ */
function pickCommand(s: RunState, cmds: Command[], rng: Rng, policy: Policy): Command | undefined {
  if (s.phase === 'event' && policy !== 'random') {
    // クエスト方針では、「離れる」系をなるべく選ばない
    if (policy === 'questSub' && s.quest.sub === 'active' && s.event?.eventId.startsWith('ev_q_garage_') && s.event.eventId !== 'ev_q_garage_s1') {
      const leave = cmds.find((x) => x.type === 'choose' && x.choiceId === 'leave');
      if (leave) return leave;
    }
    const first = cmds.find((x) => x.type === 'choose' && (['letter', 'take'].includes(x.choiceId) || (policy === 'questSub' && x.choiceId === 'search')));
    if (first) return first;
    const prefer = cmds.filter((x) => x.type === 'choose' && !['leave', 'detour'].includes(x.choiceId));
    if (prefer.length) return prefer[rng.int(0, prefer.length - 1)];
  }
  return cmds[rng.int(0, cmds.length - 1)];
}

export interface SimResult {
  seed: number;
  outcome: 'clear' | 'defeat' | 'stuck' | 'timeout' | 'error';
  endingId?: string;
  questEnding?: string;
  steps: number;
  despair: number;
  error?: string;
}

export function simulate(c: Content, seed: number, policy: Policy, characterId = 'aoi', traitSetId = 'aoi_a', maxSteps = 3000): SimResult {
  let s = newRun(c, characterId, traitSetId, seed);
  const rng = new Rng(seed ^ 0x9e3779b9);
  for (let i = 0; i < maxSteps; i++) {
    if (s.phase === 'result') {
      const base: SimResult = { seed, outcome: s.outcome?.kind ?? 'stuck', steps: i, despair: s.despair };
      if (s.outcome?.endingId) base.endingId = s.outcome.endingId;
      if (s.quest.endingId) base.questEnding = s.quest.endingId;
      return base;
    }
    const cmds = legalCommands(s, c, rng, policy);
    const cmd = pickCommand(s, cmds, rng, policy);
    if (!cmd) return { seed, outcome: 'stuck', steps: i, despair: s.despair };
    try {
      s = step(s, cmd, c);
    } catch (e) {
      return { seed, outcome: 'error', steps: i, despair: s.despair, error: `${(e as Error).message} @${s.phase} ${JSON.stringify(cmd)}` };
    }
  }
  return { seed, outcome: 'timeout', steps: maxSteps, despair: s.despair };
}
