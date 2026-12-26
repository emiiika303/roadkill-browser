/**
 * いまの場面で鳴らす曲と、曲にかける演出を決める（純粋な関数）。音はゲームのロジックに入れず、UIが状態を見て選ぶ。
 * 曲は新しい8bit音源（src/sound/data/bgm.ts）のID。割り当ては docs/sound-integration-plan.md（ディレクター承認済み）。
 */
import { despairStage, isNight, maxHp } from '../../core/rules';
import { INDOOR_SCENES } from '../../core/scenes';
import type { Content, RunState } from '../../core/types';
import type { RainLevel } from './ambience';

export interface MusicChoice {
  /** 曲のID（null は無音） */
  id: string | null;
  /** 夜：曲が決めたチャンネルを抜く（拠点の曲はオルゴールを抜く） */
  night: boolean;
  /** 絶望値（0〜1）。高いほど音程がゆらぎ、2つのパルス波がずれる */
  despair: number;
  /** 曲の速さ（危険時は1.1倍） */
  tempo: number;
  /** 低い体力の心音（1分あたりの回数。0で鳴らさない） */
  heartbeat: number;
}

/** 体力がこの割合以下で心音を鳴らし、戦闘の曲を速くする */
export const LOW_HP = 0.3;
const HEART_BPM = 72;
const DANGER_TEMPO = 1.1;

function songId(s: RunState, c: Content, sceneId: string): string | null {
  if (s.outcome) return s.outcome.kind === 'defeat' ? 'gameover' : 'ending';
  if (s.phase === 'prologue') return 'title';
  // 戦闘が終わった結果の画面は無音（長雨の回の雨音だけが残る）
  if (s.phase === 'combat' && s.combat?.over) return null;
  // 脱出ルートの最後の危機（その中の戦闘も含めて同じ曲を続ける）
  if (s.event && c.escapeRoutes.some((r) => r.eventId === s.event?.eventId)) return 'escape';
  if (s.phase === 'combat' && s.combat) {
    if (s.combat.bossFight) return 'boss';
    return s.combat.raid ? 'dangerous' : 'battle';
  }
  // 拠点の襲撃：物音だけが聞こえるように、曲を止める
  if (s.event && c.events.some((e) => e.id === s.event?.eventId && e.raid)) return null;
  const atBase = c.locations.find((l) => l.id === s.locationId)?.kind === 'base';
  if (atBase) return 'safehouse';
  if (isNight(s.clock)) return 'night';
  if (despairStage(s.despair) >= 3) return 'despair';
  return INDOOR_SCENES.has(sceneId) ? 'indoor' : 'exploration';
}

/** sceneId：いま描いている場面の絵（屋内かどうかを見る） */
export function chooseMusic(s: RunState, c: Content, sceneId: string): MusicChoice {
  const id = songId(s, c, sceneId);
  const playing = !s.outcome && s.phase !== 'prologue';
  const low = playing && s.player.hp > 0 && s.player.hp <= maxHp(s, c) * LOW_HP;
  return {
    id,
    night: playing && isNight(s.clock),
    despair: playing ? Math.round(Math.max(0, Math.min(100, s.despair)) / 10) / 10 : 0,
    tempo: low && s.phase === 'combat' ? DANGER_TEMPO : 1,
    heartbeat: low && id !== null ? HEART_BPM : 0,
  };
}

/** 雨の降る災厄（いまは「長雨」だけ） */
const RAIN_CALAMITIES: ReadonlySet<string> = new Set(['CA01']);

/** 雨の降る回か（雨音と、絵の雨で共通） */
export const isRainy = (s: RunState): boolean => RAIN_CALAMITIES.has(s.calamityId);

/** 雨音の大きさ。外では曲の下にしき、屋内の場面では小さく。ランが終わったら止める */
export function chooseRain(s: RunState, sceneId: string): RainLevel {
  if (s.outcome || !isRainy(s)) return 'off';
  return INDOOR_SCENES.has(sceneId) ? 'indoor' : 'outdoor';
}
