/**
 * 活路を街で見つける仕組み（GDD C73）。純粋な関数。
 * 何回目の探索で見つかるかは、周の始めにシードから決めて、クエストの状態（lead）に持つ。
 * ゲームの乱数は使わないので、画面を開き直しても、ほかの行動をしても変わらない。
 */
import { byId } from './content';
import { Rng } from './rng';
import type { Content, EventDef, QuestLead, QuestState, RunState } from './types';

/** 最初の1本は、ここのどれかで、1回目に必ず見つかる（拠点から近い順路の場所） */
export const FIRST_LEAD_AREAS: readonly string[] = ['residential', 'shopping', 'school'];
export const LEAD_MAX = 3;
/** ランの乱数・謎の真相とは別の並びにするための数 */
const LEAD_SALT = 0x1ead5eed;

/** その周の5本が、それぞれ何回目の探索で見つかるか。questIds と同じ並び */
export function assignLeads(c: Content, questIds: readonly string[], seed: number): QuestLead[] {
  const rng = new Rng((seed ^ LEAD_SALT) >>> 0);
  const near = questIds.filter((id) => FIRST_LEAD_AREAS.includes(byId(c.quests, id).area));
  const pool = near.length ? near : questIds;
  const first = pool[rng.int(0, pool.length - 1)];
  // 同じエリアの2本の順番も、シードで決める。最初の1本は、いつも先
  return questIds.map((id) => (id === first ? { at: 1, count: 0, order: 0 } : { at: rng.int(1, LEAD_MAX), count: 0, order: rng.int(1, 9999) }));
}

/** もう見つけたか */
export function questFound(qs: QuestState): boolean {
  return !qs.lead;
}

/** まだ見つけていないクエスト。順番どおり（同じエリアでは、前のものほど先に見つかる） */
export function openLeads(s: RunState): QuestState[] {
  return s.quests.filter((q) => q.lead).sort((a, b) => (a.lead?.order ?? 0) - (b.lead?.order ?? 0));
}

/** このエリアの探索で、いま数えている1本。なければ null */
export function activeLead(s: RunState, c: Content, area: string): QuestState | null {
  return openLeads(s).find((q) => byId(c.quests, q.questId).area === area) ?? null;
}

/** 見つかるときの「発生の場面」 */
export function callOf(c: Content, questId: string): EventDef {
  const ev = c.events.find((e) => e.kind === 'call' && e.questId === questId);
  if (!ev) throw new Error(`発生の場面がない：${questId}`);
  return ev;
}
