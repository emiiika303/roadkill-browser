/**
 * 拠点の部屋（セーフハウス1・2・ガレージ）と、コマンドごとの専用の画面を決める（純粋な関数）。
 * どの部屋を見ているかは画面だけの状態。ゲームの状態・時間・乱数は変えない。
 */
import { companionDef } from '../core/companions';
import { canRest, REST_MINUTES } from '../core/engine';
import { nightDanger } from '../core/raid';
import type { Command, Content, ResultView, RunState } from '../core/types';

export type Room = 'living' | 'back' | 'garage';
export const ROOMS: Room[] = ['living', 'back', 'garage'];
/** 部屋の絵（assets/scenes/scene_○○.png） */
export const ROOM_ART: Record<Room, string> = { living: 'safehouse_01', back: 'safehouse_02', garage: 'safehouse_03' };

/** 部屋の説明。ガレージは、部品がそろったとき・車が直ったときに変わる */
export function roomText(s: RunState, c: Content, room: Room): string {
  const g = c.text.safehouse.rooms.garage;
  if (room === 'living') {
    // 休む前に、今夜の危なさと理由を見せる（GDD C96）
    const d = canRest(s, c).ok ? nightDanger(s, c, REST_MINUTES) : null;
    return c.text.safehouse.rooms.living.text + (d ? `\n今夜の危なさ：${d.level}${d.reasons.length ? `（${d.reasons.join('・')}）` : ''}` : '');
  }
  if (room !== 'garage') return c.text.safehouse.rooms[room].text;
  if (s.vehicle.repaired) return g.repaired;
  return s.parts.length >= c.parts.length ? g.ready : g.text;
}

export interface ActScreen {
  title: string;
  /** 専用の絵のid（assets/scenes/scene_○○.png）。まだ用意されていなければ、部屋の絵を使う */
  art: string;
  room: Room;
  /** 話している仲間 */
  companionId: string | null;
  result: ResultView;
  /** 閉じたあとに出るもの：部屋・知らせ・拠点の襲撃 */
  next: 'room' | 'notice' | 'raid';
}

/** 専用の画面の絵のid。絵の一覧（docs/art-list.md）と同じ */
export const ACT_ART = ['act_rest', 'act_cook', 'act_bath', 'act_news_tv', 'act_news_radio', 'act_news_static', 'act_workbench', 'act_storage', 'act_barricade', 'act_repair'] as const;

/** 操作のあとに出す専用の画面。専用の画面がない操作や、倒れて終わったときは null */
export function actScreen(cmd: Command, after: RunState, c: Content): ActScreen | null {
  const result = after.lastResult;
  if (!result || after.outcome) return null;
  const next = after.phase === 'event' ? 'raid' : after.phase === 'notice' ? 'notice' : 'room';
  const make = (title: string, art: string, room: Room): ActScreen => ({ title, art, room, companionId: null, result, next });
  switch (cmd.type) {
    case 'rest':
      return make('休む', 'act_rest', 'living');
    case 'repair':
      return make('車の修理', 'act_repair', 'garage');
    case 'talk': {
      const name = companionDef(c, cmd.companionId).name;
      // 名前は見出しに出すので、本文の頭の「［名前］」は外す
      const text = result.text.startsWith(`［${name}］\n`) ? result.text.slice(name.length + 3) : result.text;
      return { ...make(name, ROOM_ART.living, 'living'), companionId: cmd.companionId, result: { ...result, text } };
    }
    case 'baseAction':
      switch (cmd.action) {
        case 'tend':
          return make('傷口を縛る', ROOM_ART.living, 'living');
        case 'bath':
          return make('入浴', 'act_bath', 'back');
        case 'barricade':
          return make('バリケード', 'act_barricade', 'back');
        case 'news': {
          // 停電・報道停止は操作の途中でも起きるので、出た文章のほうに合わせる
          const t = c.text.safehouse.news;
          const art = result.text === t.silent ? 'act_news_static' : result.text === t.radio ? 'act_news_radio' : 'act_news_tv';
          return make('ニュース', art, 'living');
        }
      }
      return null;
    default:
      return null;
  }
}
