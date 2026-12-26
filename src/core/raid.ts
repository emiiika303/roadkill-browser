/**
 * 拠点の襲撃の決まり（GDD C96）。どれも状態を読むだけの純粋な関数で、乱数は使わない。
 * 起きるかを引いて場面を始めるのは engine.ts、数字は data/escape/escape.json の raid、場面は data/events/raids.json。
 */
import { byId } from './content';
import { evalCondition, isNight, maxHp } from './rules';
import type { ChoiceDef, CombatStart, Content, EventDef, RaidSlot, RaidWhen, RaidWho, RunState } from './types';

/** 休む6時間のまん中が夜なら、「夜に休んだ」と数える */
export function sleepsAtNight(s: RunState, restMinutes: number): boolean {
  return isNight(s.clock + restMinutes / 2);
}

/** 襲われてから、まだ1日たっていない */
export function raidResting(s: RunState, c: Content): boolean {
  return s.base.lastRaid !== undefined && s.clock - s.base.lastRaid < c.raid.restMinutes;
}

/** 体力が半分以下（戻った時は、戦いにならない場面だけにする） */
export const hpHalf = (s: RunState, c: Content): boolean => s.player.hp * 2 <= maxHp(s, c);

/** いま起こりうる場面 */
export function raidEvents(s: RunState, c: Content, when: RaidWhen): EventDef[] {
  const quiet = when === 'back' && hpHalf(s, c);
  return c.events.filter(
    (e) =>
      e.raid?.when === when &&
      (s.eventCounts[e.id] ?? 0) < e.repeatPolicy.maxPerRun &&
      (!quiet || e.raid.quiet !== undefined) &&
      e.conditions.every((x) => evalCondition(s, c, x)),
  );
}

/** 確率の表に合う、場面の種類 */
export const raidWhen = (slot: RaidSlot): RaidWhen => (slot === 'back' ? 'back' : 'rest');

/** ふつうに起きる確率（%）：絶望値の段階＋崩壊−バリケード */
export function raidChance(s: RunState, c: Content, slot: RaidSlot): number {
  const r = c.raid;
  if (raidResting(s, c) || !raidEvents(s, c, raidWhen(slot)).some((e) => e.raid?.who !== 'caller')) return 0;
  const step = Math.min(r.despair[slot].length - 1, Math.floor(s.despair / 25));
  const n = (r.despair[slot][step] ?? 0) + r.perCollapse * s.worldChanges.length - r.perBarricade * s.base.barricade;
  return Math.max(0, Math.min(r.max[slot], n));
}

/** 必ず起きるきっかけ（1周に1回まで）。起きないなら null */
export function forcedRaid(s: RunState, c: Content, when: RaidWhen): { cause: 'caller' | 'followed' | 'collapse'; events: EventDef[]; mate?: string } | null {
  if (s.base.forcedRaid || raidResting(s, c)) return null;
  const list = raidEvents(s, c, when);
  const of = (...who: RaidWho[]): EventDef[] => list.filter((e) => e.raid && who.includes(e.raid.who));
  // 去った仲間は、拠点の場所を知っている。去ってすぐには来ない
  const mate = s.companions.find((x) => x.status === 'lost' && !x.callerDone && x.bittenAt !== null && s.clock - x.bittenAt >= c.raid.callerMinutes);
  if (mate && of('caller').length) return { cause: 'caller', events: of('caller'), mate: mate.id };
  if (s.base.followed && of('human').length) return { cause: 'followed', events: of('human') };
  if (when === 'back' && s.worldChanges.length >= c.raid.forceCollapses && s.base.lastRaid === undefined && of('echo', 'human').length)
    return { cause: 'collapse', events: of('echo', 'human') };
  return null;
}

/** 相手の出やすさ。崩壊「警察機能の崩壊」のあとは、略奪者が増える */
export function raidWeights(s: RunState, c: Content): Record<RaidWho, number> {
  const mod = c.raid.weightMods.find((x) => s.worldChanges.includes(x.worldChange));
  return { ...c.raid.weights, ...mod?.weights, caller: 0 };
}

export interface RestDanger {
  level: '低い' | '高い' | 'とても高い';
  reasons: string[];
}

/** 休む前に出す「休む時の危なさ」と、その理由 */
export function restDanger(s: RunState, c: Content, restMinutes: number): RestDanger {
  if (raidResting(s, c)) return { level: '低い', reasons: ['襲われたばかり'] };
  if (forcedRaid(s, c, 'rest')) return { level: 'とても高い', reasons: ['誰かにつけられている'] };
  const night = sleepsAtNight(s, restMinutes);
  const n = raidChance(s, c, night ? 'night' : 'day');
  const reasons = [
    ...(night ? ['夜'] : []),
    ...(s.despair >= 25 ? [`絶望値${s.despair}`] : []),
    ...(s.worldChanges.length ? [`崩壊${s.worldChanges.length}つ`] : []),
    ...(s.base.barricade ? [`補強${s.base.barricade}段階`] : []),
  ];
  return { level: n >= 30 ? 'とても高い' : n >= 15 ? '高い' : '低い', reasons };
}

/** 襲撃の場面の判定の目標値：解読していれば−3、バリケード1段階につき−1 */
export function checkTarget(s: RunState, c: Content, ch: ChoiceDef): number {
  const base = ch.check?.difficulty ?? 0;
  const raid = s.event ? byId(c.events, s.event.eventId).raid : undefined;
  if (!raid) return base;
  const known = raid.enemyId !== undefined && s.decoded.includes(raid.enemyId);
  // 去った仲間のことは、よく知っている
  return base - (known || raid.who === 'caller' ? c.raid.decodedBonus : 0) - s.base.barricade;
}

/** 空き缶の鳴子などを仕掛けてあるか */
const hasAlarm = (s: RunState, c: Content): boolean => (s.base.installed ?? []).some((id) => byId(c.items, id).base?.firstStrike);

/** 襲撃の戦闘の相手と始まり方。バリケード1段階で敵が1体減り、2段階で先に動ける。鳴子があれば、いつも先に動ける */
export function raidFight(s: RunState, c: Content, enemies: string[], start: CombatStart): { enemies: string[]; start: CombatStart } {
  const who = s.event ? byId(c.events, s.event.eventId).raid?.who : undefined;
  const list = enemies.slice(0, Math.max(1, enemies.length - (s.base.barricade >= 1 ? 1 : 0)));
  const more = c.raid.more.find((x) => x.who === who && s.worldChanges.includes(x.worldChange));
  if (more) list.push(more.enemyId);
  const strong = s.base.barricade >= 2;
  return { enemies: list, start: hasAlarm(s, c) || (strong && start !== 'ambush') ? 'first' : strong ? 'normal' : start };
}
