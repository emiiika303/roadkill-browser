/**
 * いまの場面で鳴らす曲を決める（純粋な関数）。音はゲームのロジックに入れず、UIが状態を見て選ぶ。
 * null は無音（夜の探索。GDD 4.3「無音も演出に使う」）。
 */
import { isNight } from '../../core/rules';
import { INDOOR_SCENES } from '../../core/scenes';
import type { Content, RunState } from '../../core/types';
import type { RainLevel } from './ambience';
import type { SongId } from './songs';

export function chooseSong(s: RunState, c: Content): SongId | null {
  if (s.outcome) return s.outcome.kind === 'defeat' ? 'gameover' : 'escape';
  if (s.phase === 'prologue') return 'title';
  // 脱出ルートの最後の危機（その中の戦闘も含めて同じ曲を続ける）
  if (s.event && c.escapeRoutes.some((r) => r.eventId === s.event?.eventId)) return 'crisis';
  if (s.phase === 'combat' && s.combat) return s.combat.bossFight ? 'boss' : 'combat';
  const night = isNight(s.clock);
  const atBase = c.locations.find((l) => l.id === s.locationId)?.kind === 'base';
  if (atBase) return night ? 'baseNight' : 'base';
  return night ? null : 'explore';
}

/** 雨の降る災厄（いまは「長雨」だけ） */
const RAIN_CALAMITIES: ReadonlySet<string> = new Set(['CA01']);

/** 雨音の大きさ。外では曲の下にしき、屋内の場面では小さく。ランが終わったら止める */
export function chooseRain(s: RunState, sceneId: string): RainLevel {
  if (s.outcome || !RAIN_CALAMITIES.has(s.calamityId)) return 'off';
  return INDOOR_SCENES.has(sceneId) ? 'indoor' : 'outdoor';
}
