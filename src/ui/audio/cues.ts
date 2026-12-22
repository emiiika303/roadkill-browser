/**
 * 1回の操作の前後の状態から、鳴らす効果音を決める（純粋な関数）。
 * ロジックには音のことを入れず、UIが状態の変化を見て鳴らす。
 * 効果音は新しい8bit音源（src/sound/data/sfx.ts）のID。割り当ては docs/sound-integration-plan.md（ディレクター承認済み）。
 * 'radio' だけは効果音ではなく、ラジオのノイズ（ambience.ts）を鳴らす合図。
 */
import { byId } from '../../core/content';
import { despairStage, infectionStage } from '../../core/rules';
import type { Command, Content, RunState } from '../../core/types';

export type Cue =
  // 戦闘
  | 'punch'
  | 'blade'
  | 'blunt'
  | 'hit'
  | 'miss'
  | 'critical'
  | 'damage'
  | 'dodge'
  | 'appear'
  | 'scream'
  | 'kill'
  | 'lastFall'
  | 'battleEnd'
  | 'molotov'
  // 探索・イベント
  | 'step'
  | 'door'
  | 'found'
  | 'itemGet'
  | 'itemUse'
  | 'warning'
  | 'infection'
  | 'despairUp'
  | 'questDone'
  | 'death'
  // このゲームだけの音
  | 'levelUp'
  | 'recruit'
  | 'companionLost'
  | 'radio';

const GONE = ['left', 'lost'];
/** 刃物の音を鳴らす武器（それ以外の武器は鈍器、素手は素手の音）。音の分け方だけなのでUIに置く */
export const BLADE_WEAPONS: ReadonlySet<string> = new Set(['w_kitchen_knife', 'w_machete', 'w_fire_axe', 'w_pipe_spear']);
const STAGE = ['none', 'latent', 'fever', 'late'];

function stock(s: RunState): number {
  return s.inventory.reduce((n, e) => n + e.qty, 0) + Object.values(s.materials).reduce((n, v) => n + v, 0);
}

function attackCue(s: RunState): Cue {
  const w = s.equipment.weapon;
  if (!w) return 'punch';
  return BLADE_WEAPONS.has(w.itemId) ? 'blade' : 'blunt';
}

export function soundCues(before: RunState, after: RunState, cmd: Command, c: Content): Cue[] {
  const cues: Cue[] = [];
  const bc = before.combat;
  const ac = after.combat;
  const fighting = cmd.type === 'combatExecute' && !!bc && !!ac;

  // 戦闘が始まった：エコーズがいれば「感染者出現」、拠点の襲撃と不意打ちは「危険警告」
  if (ac && !ac.over && (!bc || bc.over)) {
    if (ac.raid || ac.opening === 'ambush') cues.push('warning');
    else if (ac.enemies.some((e) => !byId(c.enemies, e.enemyId).human)) cues.push('appear');
  }

  // 自分の攻撃：武器の音 → 当たったか
  if (fighting && bc && ac) {
    const acts = cmd.type === 'combatExecute' ? cmd.actions : [];
    if (acts.some((a) => a.action === 'throw')) cues.push('molotov');
    const attacked = acts.some((a) => a.action === 'attack' || a.action === 'strong');
    if (attacked) {
      cues.push(attackCue(before));
      const hurt = bc.enemies.some((e) => {
        const now = ac.enemies.find((x) => x.uid === e.uid);
        return !!now && (now.hp < e.hp || (now.dead && !e.dead));
      });
      if (!hurt) cues.push('miss');
      else cues.push(acts.some((a) => a.action === 'strong') ? 'critical' : 'hit');
    }
    if (ac.enemies.some((e) => e.dead && !e.gone && !bc.enemies.find((x) => x.uid === e.uid)?.dead)) cues.push(ac.over === 'win' ? 'lastFall' : 'kill');
  }

  // 体力が減った・噛まれた・感染した
  const newlyInfected = before.player.infection === null && after.player.infection !== null;
  const bitten = after.companions.some((x) => x.status === 'bitten' && before.companions.find((y) => y.id === x.id)?.status === 'with');
  if (after.player.hp < before.player.hp || bitten) cues.push('damage');
  else if (fighting && cmd.type === 'combatExecute' && cmd.actions.some((a) => a.action === 'guard')) {
    // 守っていて体力が減らなかった：攻めてくる敵がいたら「回避」
    if (bc?.enemies.some((e) => !e.dead && !e.gone && e.intent !== 'stunned' && e.intent !== 'left')) cues.push('dodge');
  }
  if (newlyInfected || STAGE.indexOf(infectionStage(after)) > STAGE.indexOf(infectionStage(before))) cues.push('infection');

  // 叫ぶ敵：ラウンドの始めに叫べて、終わりにもまだ立っていれば、叫んだ
  if (fighting && bc && ac) {
    const screamed = bc.enemies.some((e) => {
      if (!(byId(c.enemies, e.enemyId).screamNoise ?? 0)) return false;
      if (e.dead || e.gone || e.silenced || e.intent === 'stunned' || e.intent === 'left') return false;
      const now = ac.enemies.find((x) => x.uid === e.uid);
      return !!now && !now.dead && !now.gone && !now.silenced;
    });
    if (screamed) cues.push('scream');
  }
  if (bc && ac && ac.reinforcements > bc.reinforcements) cues.push('appear');
  // 倒して終わったときは、倒れる音だけを響かせる。去った・逃げたときは「戦闘終了」
  if (bc && !bc.over && ac && (ac.over === 'win' || ac.over === 'fled') && !cues.includes('lastFall')) cues.push('battleEnd');

  // 戦闘で上がったレベルの音は、結果の画面を閉じるときに鳴らす（結果の画面は静かなまま）
  if (ac?.over ? false : bc?.over ? (bc.result?.levels ?? 0) > 0 : after.player.pendingLevelUps > before.player.pendingLevelUps) cues.push('levelUp');

  const was = new Map(before.companions.map((x) => [x.id, x.status]));
  if (after.companions.some((x) => x.status === 'with' && !was.has(x.id))) cues.push('recruit');
  if (after.companions.some((x) => GONE.includes(x.status) && !GONE.includes(was.get(x.id) ?? 'left'))) cues.push('companionLost');

  // 移動：拠点に出入りしたらドア、それ以外は足音
  if (after.locationId !== before.locationId) {
    const base = (id: string): boolean => c.locations.find((l) => l.id === id)?.kind === 'base';
    cues.push(base(after.locationId) || base(before.locationId) ? 'door' : 'step');
  }

  if (cmd.type === 'useItem' && stock(after) < stock(before)) cues.push('itemUse');
  if (after.parts.length > before.parts.length) cues.push('itemGet');
  else if ((cmd.type === 'explore' || cmd.type === 'choose') && stock(after) > stock(before)) cues.push('found');

  if (despairStage(after.despair) > despairStage(before.despair)) cues.push('despairUp');
  if (after.quests.filter((q) => q.done).length > before.quests.filter((q) => q.done).length) cues.push('questDone');

  if (!before.outcome && after.outcome?.kind === 'clear') cues.push('questDone');
  if (!before.outcome && after.outcome?.kind === 'defeat') cues.push('death');
  if (cmd.type === 'baseAction' && cmd.action === 'news') cues.push('radio');
  return [...new Set(cues)];
}
