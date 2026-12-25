/**
 * 脱出計画の一覧の中身（純粋な関数）。「脱出計画」の画面と、地図の下の欄で、同じ名前と数を出す。
 * まだ見つけていない活路は、題名を出さず、場所の名前と手帳の文（どんな部品が、なぜそこにありそうか）を出す。
 */
import { byId } from '../core/content';
import { availableQuestStages, partsCount, vehicleDef, type QuestStageRef } from '../core/engine';
import { openLeads, questFound } from '../core/leads';
import type { Content, QuestState, RunState } from '../core/types';

export const PLAN_NAME = '脱出計画';

export interface PlanRow {
  /** 車を直す行は null */
  quest: QuestState | null;
  /** 題名。まだ見つけていなければ、手帳の文 */
  text: string;
  /** 場所の名前。まだ見つけていないときだけ */
  area: string | null;
  /** 部品の名前。まだ見つけていなければ null */
  part: string | null;
  found: boolean;
  done: boolean;
}

/** 見出しの右に出す数：「部品 2／5」。車が直っていれば「・車○」 */
export function planCount(s: RunState, c: Content): string {
  return `部品 ${partsCount(s, c)}${s.vehicle.repaired ? '・車○' : ''}`;
}

/** 地図と同じ、短い場所の名前 */
export function areaName(c: Content, id: string): string {
  return byId(c.locations, id).name.replace(/（.*）/, '');
}

/** 手帳の文を1行につなげる（地図の下の欄と、記録の表） */
export const noteLine = (note: string): string => note.replace(/\n　*/g, '');

export type AreaMark = '！' | '？';
/** 地図の印：進める活路があれば「！」、まだ見つけていない活路があれば「？」。両方あれば「！」 */
export function areaMarks(s: RunState, c: Content): Map<string, AreaMark> {
  const marks = new Map<string, AreaMark>();
  for (const q of openLeads(s)) marks.set(byId(c.quests, q.questId).area, '？');
  for (const st of availableQuestStages(s, c)) marks.set(st.stage.area, '！');
  return marks;
}

export function planRows(s: RunState, c: Content): PlanRow[] {
  const rows = s.quests.map((qs): PlanRow => {
    const q = byId(c.quests, qs.questId);
    const found = questFound(qs);
    return { quest: qs, text: found ? q.title : q.note, area: found ? null : areaName(c, q.area), part: found ? byId(c.parts, q.partId).name : null, found, done: qs.done };
  });
  return [...rows, { quest: null, text: `${vehicleDef(s, c).name}を直す`, area: null, part: null, found: true, done: s.vehicle.repaired }];
}

/** 見つけた活路の題名。まだなら null（ボタンや印には、行き先だけを出す） */
export function foundTitle(s: RunState, c: Content, questId: string): string | null {
  const qs = s.quests.find((x) => x.questId === questId);
  return qs && questFound(qs) ? byId(c.quests, questId).title : null;
}

/** 向かう先を選ぶボタンの下に出す文。行き先がなくなるのは、部品がそろったときだけ */
export function pathsLabel(s: RunState, c: Content, stages: readonly QuestStageRef[], what: string): string {
  if (stages.length) return `行き先 ${stages.length}つ・${what}`;
  return s.parts.length >= c.parts.length ? '部品はそろった' : 'まだ活路は見えない';
}

/** 現地へ向かう・その場で進めるボタンの文字（探索と地図で同じ） */
export function pathCommand(st: QuestStageRef, here: boolean): string {
  const verb = here ? '先へ進む' : st.sub ? '寄り道へ向かう' : '活路へ向かう';
  return `${here && st.sub ? '［寄り道］' : ''}${verb}：${st.stage.label}`;
}
