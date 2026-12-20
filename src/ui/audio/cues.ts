/**
 * 1回の操作の前後の状態から、鳴らす効果音を決める（純粋な関数）。
 * ロジックには音のことを入れず、UIが状態の変化を見て鳴らす。
 */
import { byId } from '../../core/content';
import type { Command, Content, RunState } from '../../core/types';

export type Cue =
  | 'hit'
  | 'bite'
  | 'molotov'
  | 'scream'
  | 'reinforce'
  | 'levelUp'
  | 'recruit'
  | 'companionLost'
  | 'part'
  | 'escape'
  | 'radio';

const GONE = ['left', 'lost'];

export function soundCues(before: RunState, after: RunState, cmd: Command, c: Content): Cue[] {
  const cues: Cue[] = [];
  const bc = before.combat;
  const ac = after.combat;

  if (cmd.type === 'combatExecute' && cmd.actions.some((a) => a.action === 'throw')) cues.push('molotov');

  // 体力が減った：噛みつこうとしていた敵がいれば「噛まれた」、それ以外は「打たれた」
  const newlyInfected = before.player.infection === null && after.player.infection !== null;
  if (after.player.hp < before.player.hp) {
    const biter = bc?.enemies.some((e) => !e.dead && !e.gone && e.intent === 'bite' && !byId(c.enemies, e.enemyId).human);
    cues.push(biter || newlyInfected ? 'bite' : 'hit');
  } else if (newlyInfected) cues.push('bite');

  // 叫ぶ敵：ラウンドの始めに叫べて、終わりにもまだ立っていれば、叫んだ
  if (cmd.type === 'combatExecute' && bc && ac) {
    const screamed = bc.enemies.some((e) => {
      if (!(byId(c.enemies, e.enemyId).screamNoise ?? 0)) return false;
      if (e.dead || e.gone || e.silenced || e.intent === 'stunned' || e.intent === 'left') return false;
      const now = ac.enemies.find((x) => x.uid === e.uid);
      return !!now && !now.dead && !now.gone && !now.silenced;
    });
    if (screamed) cues.push('scream');
  }
  if (bc && ac && ac.reinforcements > bc.reinforcements) cues.push('reinforce');

  if (after.player.pendingLevelUps > before.player.pendingLevelUps) cues.push('levelUp');

  const was = new Map(before.companions.map((x) => [x.id, x.status]));
  if (after.companions.some((x) => x.status === 'with' && !was.has(x.id))) cues.push('recruit');
  if (after.companions.some((x) => GONE.includes(x.status) && !GONE.includes(was.get(x.id) ?? 'left'))) cues.push('companionLost');
  if (after.companions.some((x) => x.status === 'bitten' && was.get(x.id) === 'with') && !cues.includes('bite')) cues.push('bite');

  if (after.parts.length > before.parts.length) cues.push('part');
  if (!before.outcome && after.outcome?.kind === 'clear') cues.push('escape');
  if (cmd.type === 'baseAction' && cmd.action === 'news') cues.push('radio');
  return cues;
}
