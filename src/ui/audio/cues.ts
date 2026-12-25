/**
 * 1回の操作の前後の状態から、鳴らす効果音を決める（純粋な関数）。
 * ロジックには音のことを入れず、UIが状態の変化を見て鳴らす。
 * 効果音は新しい8bit音源（src/sound/data/sfx.ts）のID。割り当ては docs/sound-integration-plan.md（ディレクター承認済み）。
 * 'radio' だけは効果音ではなく、ラジオのノイズ（ambience.ts）を鳴らす合図。
 */
import { byId } from '../../core/content';
import { despairStage, infectionStage } from '../../core/rules';
import { levelCard } from '../../core/story';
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

  // レベルアップの音は、演出の1枚が出るときに鳴らす（戦闘の結果や、イベントの結果を読んでいるあいだは静かなまま）
  const card = levelCard(after, c);
  if (card && card.to !== levelCard(before, c)?.to) cues.push('levelUp');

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

/**
 * 次の音を鳴らすまでの間（ミリ秒）。1回の操作で起きた音を同時に鳴らすと、同じチャンネルを取り合って1つしか聞こえないので、
 * 順番に鳴らす。次の音の優先度が低いことがある音は、鳴り終わるまで待つ（sound.test.ts で確かめている）。
 */
const NEXT_MS: Record<Cue, number> = {
  molotov: 620,
  punch: 170,
  blade: 230,
  blunt: 260,
  hit: 240,
  critical: 470,
  miss: 370,
  kill: 480,
  damage: 370,
  dodge: 340,
  infection: 970,
  scream: 910,
  appear: 870,
  warning: 910,
  lastFall: 1170,
  battleEnd: 1110,
  levelUp: 970,
  recruit: 1140,
  companionLost: 1170,
  door: 1040,
  step: 230,
  itemUse: 870,
  itemGet: 740,
  found: 540,
  despairUp: 1070,
  questDone: 1170,
  death: 0,
  radio: 0,
};

/** 次の音を重ねてもよい音の、鳴り終わるまでの長さ（ミリ秒）。知らせの音は、ここまで待つ */
const TAIL_MS: Partial<Record<Cue, number>> = { molotov: 1100, punch: 300, blade: 400, blunt: 470, kill: 570 };
/** 知らせの音（優先度が低い。戦闘の音が鳴り終わってから鳴らす） */
const NOTICE: ReadonlySet<Cue> = new Set<Cue>(['battleEnd', 'levelUp', 'recruit', 'companionLost', 'door', 'step', 'itemUse', 'itemGet', 'found', 'despairUp', 'questDone']);

/** 鳴らす順番（攻撃 → 当たったか → 倒れる → 反撃 → 体と心の変化 → 知らせ） */
export const CUE_ORDER = Object.keys(NEXT_MS) as readonly Cue[];

/** 1回の操作で起きた音を、いつ鳴らすか（ミリ秒）。純粋な関数 */
export function cueTimeline(cues: readonly Cue[]): { cue: Cue; at: number }[] {
  let list = [...new Set(cues)];
  // 外れたときは空を切る音だけ（打撃の音は当たったときの音）
  if (list.includes('miss')) list = list.filter((x) => x !== 'punch' && x !== 'blade' && x !== 'blunt');
  // 倒れたときは、最後の一撃と倒れる音だけ（このあとゲームオーバーの曲になる）
  if (list.includes('death')) list = list.filter((x) => x === 'damage' || x === 'death');
  list.sort((a, b) => CUE_ORDER.indexOf(a) - CUE_ORDER.indexOf(b));
  let at = 0;
  let tail = 0;
  return list.map((cue) => {
    // ラジオは別の仕組みで鳴るので、待たせない
    if (cue === 'radio') return { cue, at: 0 };
    const now = NOTICE.has(cue) ? Math.max(at, tail) : at;
    at = now + NEXT_MS[cue];
    tail = Math.max(tail, now + (TAIL_MS[cue] ?? 0));
    return { cue, at: now };
  });
}
