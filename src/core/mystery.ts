/**
 * 謎を解く依頼（クエストのアドベンチャー化）：周回ごとの真相、調べられる場所、手がかりのメモ。
 * 真相と調べられる場所はシードから決まるので、ゲームの乱数を進めず、セーブにも書かない。
 * 見つけた手がかりは flags に残す。
 */
import { Rng } from './rng';
import type { ClueDef, Content, QuestDef, RunState, TruthDef } from './types';

/** クエストごとに別の並びになる乱数。何度呼んでも同じ結果 */
function questRng(s: RunState, questId: string, salt: number): Rng {
  let h = 0x811c9dc5;
  for (const ch of questId) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193);
  return new Rng((s.seed ^ h ^ Math.imul(salt, 0x9e3779b1)) >>> 0);
}

const defOf = (c: Content, questId: string): QuestDef | undefined => c.quests.find((q) => q.id === questId);

/** この周回の真相。謎のない依頼なら null */
export function truthOf(s: RunState, c: Content, questId: string): TruthDef | null {
  const m = defOf(c, questId)?.mystery;
  if (!m) return null;
  return questRng(s, questId, 1).weighted(m.truths.map((t) => ({ value: t, weight: t.weight }))) ?? null;
}

export const clueFlag = (questId: string, clueId: string): string => `clue:${questId}:${clueId}`;
export const keyClueFlag = (questId: string): string => `clue:${questId}!`;

export function hasClue(s: RunState, questId: string, clueId: string): boolean {
  return s.flags[clueFlag(questId, clueId)] ?? false;
}

/** 決め手になる手がかりか（真相によって変わる） */
export function isKeyClue(s: RunState, c: Content, questId: string, clue: ClueDef): boolean {
  const t = truthOf(s, c, questId);
  return !!t && (clue.keyFor ?? []).includes(t.id);
}

/** この周回で調べられる場所（手がかりのid）。いつも出る場所と、残りからの抽選 */
export function offeredSpots(s: RunState, c: Content, questId: string): string[] {
  const m = defOf(c, questId)?.mystery;
  if (!m) return [];
  const spots = m.clues.filter((x) => x.spot).map((x) => x.id);
  const rest = questRng(s, questId, 2).shuffle(spots.filter((id) => !m.alwaysSpots.includes(id)));
  const pick = new Set([...m.alwaysSpots, ...rest].slice(0, m.offerSpots));
  return spots.filter((id) => pick.has(id));
}

/** まだ調べられる回数 */
export function searchesLeft(s: RunState, c: Content, questId: string): number {
  const m = defOf(c, questId)?.mystery;
  if (!m) return 0;
  return Math.max(0, m.searchLimit - m.clues.filter((x) => x.spot && hasClue(s, questId, x.id)).length);
}

export interface ClueNote {
  id: string;
  place: string;
  text: string;
  key: boolean;
}

/** 手がかりのメモ（見つけたものだけ） */
export function clueNotes(s: RunState, c: Content, questId: string): ClueNote[] {
  const m = defOf(c, questId)?.mystery;
  const t = truthOf(s, c, questId);
  if (!m || !t) return [];
  return m.clues.filter((x) => hasClue(s, questId, x.id)).map((x) => ({ id: x.id, place: x.place, text: x.texts[t.id] ?? '', key: (x.keyFor ?? []).includes(t.id) }));
}
