/**
 * いまの場面で鳴らす曲を決める（純粋な関数）。音はゲームのロジックに入れず、UIが状態を見て選ぶ。
 * null は無音（夜の探索。GDD 4.3「無音も演出に使う」）。
 */
import { isNight } from '../../core/rules';
import type { Content, RunState } from '../../core/types';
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
