/**
 * AP戦闘（GDD 7章）。行動を予約し、まとめて実行する。
 * 距離の概念はない（GDD v0.7）。全員が全力疾走することは、先制・不意打ちと逃げにくさで表す。
 * 判定は10面サイコロ＋能力値（GDD v0.7 5.1）。
 */
import {
  ASK_FEAR,
  ASK_REFUSE_FEAR,
  ASK_TRUST,
  askPercent,
  BITE_INFECT_CHANCE,
  biteCompanion,
  changeFear,
  changeTrust,
  activeSkill,
  companionDef,
  dishMultiplier,
  fearAll,
  healBonusPercent,
  infectionCheck,
  onCallerDefeated,
} from './companions';
import { byId } from './content';
import { asFoe, attackLine, band, meOf, signLine, tell, whoOf } from './narrate';
import { currentSpeech, mutterLine, type SpeechKind, speechLine } from './speech';
import {
  addAreaNoise,
  addItem,
  infectionDecodeMod,
  infectionStage,
  addMaterial,
  BASE_AP,
  changeDespair,
  changeHp,
  changeMind,
  checkDefeat,
  companionApBonus,
  companionDecodeBonus,
  checkMod,
  effectiveStat,
  gainXp,
  individualKnown,
  revealStep,
  conditionDecodeMod,
  conditionFleeMod,
  conditionHitMod,
  type Ctx,
  hasCondition,
  hasTrait,
  traitsOf,
  traitSum,
  removeCondition,
  MEAL_MINUTES,
  MEAL_MINUTES_LONG,
  mealValue,
  removeItem,
  TARGET,
  tally,
} from './rules';
import type {
  CombatAction,
  CombatActionId,
  CombatBefore,
  CombatEdge,
  CombatOpen,
  CombatResult,
  CombatStart,
  CombatState,
  CombatTurn,
  Content,
  Dice,
  EnemyDef,
  EnemyState,
  IntentKind,
  ItemDef,
  RunState,
  WeaponWeight,
} from './types';

export const ACTION_DEFS: Record<CombatActionId, { label: string; ap: number; needsTarget: boolean; help: string }> = {
  attack: { label: '攻撃', ap: 4, needsTarget: true, help: '武器で攻撃する。APと騒音は武器しだい（軽い3・ふつう4・重い5）' },
  strong: { label: '強攻撃', ap: 6, needsTarget: true, help: 'ダメージ1.8倍。APは攻撃+2。外すと体勢を崩す（次のAP−2）。構える・突き飛ばすとは組めない' },
  push: { label: '突き飛ばす', ap: 6, needsTarget: true, help: '成功すると敵の次の攻撃が空振りする。ダメージ3' },
  guard: { label: '構える', ap: 6, needsTarget: false, help: 'このターンに受けるダメージを半分にする（掴まれにくくもなる）' },
  decoy: { label: '囮を投げる', ap: 2, needsTarget: true, help: '敵の次の行動を囮に向け、騒音を移す' },
  aim: { label: '狙う', ap: 2, needsTarget: false, help: '次の攻撃の命中+2' },
  heal: { label: '応急処置', ap: 5, needsTarget: false, help: '治療品を使う' },
  eat: { label: '料理を食べる', ap: 2, needsTarget: false, help: '持っている料理を1つ食べる' },
  shake: { label: '振りほどく', ap: 4, needsTarget: false, help: '掴まれた状態から抜け出す' },
  observe: { label: '観察する', ap: 2, needsTarget: true, help: '応え方が1手分かる（感覚）' },
  answer: { label: '残響に応える', ap: 2, needsTarget: true, help: '応え方を順に選ぶ。正解で停止、失敗で激昂' },
  talk: { label: '話しかける', ap: 3, needsTarget: true, help: '人間を説得して退かせる（魅力）' },
  throw: { label: '火炎瓶を投げる', ap: 3, needsTarget: false, help: '敵全員にダメージ。騒音が大きい。屋内では使えない' },
  flee: { label: '逃げる', ap: 7, needsTarget: false, help: '敏捷で判定。敵が止まっていると有利' },
  ask: { label: '仲間に頼む', ap: 4, needsTarget: false, help: '同行している仲間に手を借りる。1人につき1戦闘1回。頼むたびに恐怖が上がり、噛まれるおそれもある' },
};

/** 素手：弱いが、静かで速い */
export const UNARMED: NonNullable<ItemDef['weapon']> = { weight: 'light', damage: { n: 1, s: 4, plus: 0 }, accuracy: 0, pushBonus: 0, noise: 0 };

/** 難しさの数字（V1.0計画の段階1と、試遊2回目の感想。数字は仮） */
export const BALANCE = {
  /** 出目10の会心の一撃・敵の大きな一撃の倍率 */
  crit: 1.5,
  heavy: 1.5,
  /** 噛みつき・殴りの予兆が、大きな一撃の前ぶれになる割合 */
  heavyChance: 0.25,
  /** 力をためる主（所長）：大きな一撃になる割合と倍率 */
  chargeChance: 0.6,
  charge: 2,
  /** 傷をふさぐ主（院長）：3ターンごとに戻る体力 */
  mend: 4,
  /** 動いている主（人間以外）に、1回の攻撃で通るダメージの上限。使うAPと同じだけ通る。強攻撃は+2 */
  bossGuard: { light: 3, normal: 4, heavy: 5 } as Record<WeaponWeight, number>,
  bossGuardStrong: 2,
  /** 声・噛みつきで減る精神力 */
  mindLoss: 2,
  /** 戦ってから逃げたときの絶望値 */
  fleeDespair: 3,
};

/** 武器の重さごとの攻撃のAP（GDD 7.3、P4）。強攻撃はこれに+2 */
export const WEIGHT_AP: Record<WeaponWeight, number> = { light: 3, normal: 4, heavy: 5 };
export const WEIGHT_LABEL: Record<WeaponWeight, string> = { light: '軽い', normal: 'ふつう', heavy: '重い' };
const STRONG_EXTRA_AP = 2;
/** 強攻撃と同じターンに組めない守りの行動（C39：APの数ではなく決まりで止める） */
const GUARD_ACTIONS: CombatActionId[] = ['guard', 'push'];

/** サイコロの幅（最小、最大） */
export const diceRange = (d: Dice): [number, number] => [d.n + d.plus, d.n * d.s + d.plus];
const rollDice = (ctx: Ctx, d: Dice): number => Array.from({ length: d.n }, () => ctx.rng.int(1, d.s)).reduce((a, b) => a + b, d.plus);

/** 武器の重さとAPの説明（例「重い・攻撃5AP／強攻撃7AP」）。UIの表示用 */
export function weaponWeightText(w: NonNullable<ItemDef['weapon']>): string {
  const ap = WEIGHT_AP[w.weight];
  const [lo, hi] = diceRange(w.damage);
  return `${WEIGHT_LABEL[w.weight]}・ダメージ${lo}〜${hi}・攻撃${ap}AP／強攻撃${ap + STRONG_EXTRA_AP - (w.strongApCut ?? 0)}AP`;
}
/** 命中・振りほどきはふつう、突き飛ばし・掴みへの抵抗・逃走は少し難しい */
const HIT_TARGET = TARGET.normal;
const PUSH_TARGET = 13;
const FLEE_TARGET = 13;
const PUSH_DAMAGE = 3;
const GRAB_RESIST_TARGET = 11;
const MAX_REINFORCEMENTS = 2;
/** ボス戦・拠点襲撃の増援は1回まで（P2の調整。逃げられない戦いや、はじめから複数の敵がいる戦いで増援が重なると詰むため） */
const MAX_REINFORCEMENTS_BOSS = 1;
const MAX_ANSWERS = 2;
const MAX_RAGE = 4;

export const OPENING_LABEL = { first: '先制！', normal: '', ambush: '不意打ち！' } as const;
export const INTENT_LABEL: Record<IntentKind | 'stunned' | 'left', { sign: string; action: string }> = {
  grab: { sign: '腕を伸ばしている', action: '掴み' },
  bite: { sign: '口を開いている', action: '噛みつき（感染のおそれ）' },
  echo: { sign: '立ち止まっている', action: '残響' },
  knock: { sign: '体を震わせている', action: '叩く（騒音）' },
  stunned: { sign: '動きを止めている', action: '行動しない' },
  left: { sign: '去っていく', action: '離脱' },
};

/** 人間の敵の予兆（噛まない・残響がない） */
const HUMAN_INTENT_LABEL: Partial<Record<IntentKind, { sign: string; action: string }>> = {
  bite: { sign: '武器を振り上げている', action: '殴る' },
  echo: { sign: '口を開いている', action: '怒鳴る' },
};

export function intentLabel(c: Content, e: EnemyState): { sign: string; action: string } {
  const def = byId(c.enemies, e.enemyId);
  if (e.heavy && e.intent === 'bite') return def.human ? { sign: '大きく振りかぶっている', action: '大きな一撃' } : { sign: '大きく息を吸っている', action: '大きな噛みつき' };
  if (def.human && e.intent !== 'stunned' && e.intent !== 'left') {
    if (e.intent === 'grab' && def.human.robs) return { sign: '腕を伸ばしている', action: '掴み（荷物を奪う）' };
    const h = HUMAN_INTENT_LABEL[e.intent];
    if (h) return h;
  }
  return INTENT_LABEL[e.intent];
}

/** 敵の欄に出す台詞：エコーズは状況に合わせた残響、人間は怒鳴り声 */
export function enemyLine(s: RunState, c: Content, e: EnemyState): { kind: SpeechKind | 'human'; text: string } {
  const human = byId(c.enemies, e.enemyId).human;
  return human ? { kind: 'human', text: human.lines[0] ?? '……' } : currentSpeech(s, c, e);
}

/** エコーズの台詞をログに書く。直前の描写に同じ言葉が入っているときは、くり返さない */
function say(ctx: Ctx, e: EnemyState, kind: SpeechKind, log: string[]): void {
  const line = speechLine(ctx.s, ctx.c, e, kind);
  if (!line || log[log.length - 1]?.includes(`「${line}」`)) return;
  log.push(asFoe(`${enemyName(ctx, e)}「${line}」`, e));
}

/** 初めて傷ついて、まだ倒れていないときの台詞 */
function sayHurt(ctx: Ctx, e: EnemyState, before: number, log: string[]): void {
  if (e.hp > 0 && before >= byId(ctx.c.enemies, e.enemyId).hp) say(ctx, e, 'hurt', log);
}

/** 当たったあとの相手の様子。同じターンに続けて当てたときは、弱り具合が変わったときだけ書く（長くしない） */
function react(ctx: Ctx, e: EnemyState, before: number, log: string[]): void {
  const def = byId(ctx.c.enemies, e.enemyId);
  if (e.hp <= 0) return;
  const now = band(e, def);
  const first = log.filter((l) => l.startsWith(`（${enemyName(ctx, e)}に`)).length <= 1;
  if (!first && now === band({ ...e, hp: before }, def)) return;
  log.push(asFoe(tell(ctx, `${e.enemyId}.react.${now}`, def.narration.react[now], { who: enemyName(ctx, e) }), e));
}

/** 人間の敵：倒すと精神力−2・絶望値+2。逃げ出すのは毎ターン50% */
export const HUMAN_KILL_MIND = 2;
export const HUMAN_KILL_DESPAIR = 2;
export const HUMAN_FLEE_CHANCE = 0.5;

/** ボスの人間は、体力が半分を切るまで話を聞かない */
export function talkReady(c: Content, e: EnemyState): boolean {
  const def = byId(c.enemies, e.enemyId);
  return !!def.human && (!def.isBoss || e.hp <= def.hp / 2);
}

// ---------------------------------------------------------------- 準備

/** 戦闘のAPの上限（特性と仲間を合わせても、ここまで。GDD 12.2） */
export const AP_CAP = 12;

/** 影の場面の結果で付く、その戦闘だけの効果の大きさ（数字は仮。GDD C70） */
export const BRACED_AP = 2;
export const SPRAINED_FLEE = -2;
export const LOUD_NOISE = 2;
export const STRUCK_DAMAGE = 8;
/** 画面に出す名前と、戦闘の始まりに出す知らせ */
export const EDGE_LABEL: Record<CombatEdge, { name: string; note: string }> = {
  heard: { name: '声を聞いた', note: '応え方の1手目が分かっている' },
  braced: { name: '身構えた', note: `最初のターンだけ、AP＋${BRACED_AP}` },
  sprained: { name: '足をくじいた', note: 'この戦いでは、逃げにくい' },
  loud: { name: '響いた音', note: `騒音${LOUD_NOISE}で始まる` },
  struck: { name: '先に殴った', note: `${STRUCK_DAMAGE}ダメージ` },
};

function applyEdge(cs: CombatState, edge: CombatEdge): void {
  cs.edge = edge;
  const e = cs.enemies[0];
  if (edge === 'loud') cs.noise = LOUD_NOISE;
  else if (edge === 'heard' && e) e.known = Math.max(e.known, 1);
  else if (edge === 'struck' && e) e.hp = Math.max(1, e.hp - STRUCK_DAMAGE);
}

export function apMax(s: RunState, c: Content): number {
  let ap = Math.min(AP_CAP, BASE_AP + (hasTrait(s, c, 'apBonus')?.value ?? 0) + companionApBonus(s, c));
  if (s.combat?.offBalance) ap -= 2;
  // 力の出る弁当（上限とは別に足す）
  ap += mealValue(s, c, 'ap');
  // 身構えた：最初のターンだけ（上限とは別に足す）
  if (s.combat?.edge === 'braced' && s.combat.round === 1) ap += BRACED_AP;
  return ap;
}

/** 行動のAP。攻撃・強攻撃は武器の重さで変わる（P4）。［トリアージ］などの特性で減る。最低1 */
export function actionAp(s: RunState, c: Content, id: CombatActionId): number {
  let ap = ACTION_DEFS[id].ap;
  if (id === 'attack' || id === 'strong') {
    const w = weaponOf(s, c);
    ap = WEIGHT_AP[w.weight] + (id === 'strong' ? STRONG_EXTRA_AP - (w.strongApCut ?? 0) : 0);
  }
  for (const x of traitsOf(s, c, 'apCost')) if (x.action === id) ap -= x.value;
  return Math.max(1, ap);
}

/** 特性による命中の補正（［狙いすまし］、［工具さばき］は決まった武器のときだけ） */
export function traitAccuracy(s: RunState, c: Content): number {
  const w = s.equipment.weapon?.itemId;
  return traitsOf(s, c, 'accuracyBonus').reduce((n, x) => n + (!x.weaponIds || (w && x.weaponIds.includes(w)) ? x.value : 0), 0);
}

export function weaponOf(s: RunState, c: Content): NonNullable<ItemDef['weapon']> {
  const w = s.equipment.weapon;
  return w ? (byId(c.items, w.itemId).weapon ?? UNARMED) : UNARMED;
}

function pickIntent(ctx: Ctx, e: EnemyState): EnemyState['intent'] {
  if (e.dead) return 'left';
  if (e.stun > 0) return 'stunned';
  const def = byId(ctx.c.enemies, e.enemyId);
  return ctx.rng.weighted(def.contactPool.map((p) => ({ value: p.intent, weight: p.weight }))) ?? 'bite';
}

/** 次の動きを決める。噛みつき・殴りは、ときどき前ぶれのある大きな一撃になる（群れは何度も噛むので、ならない） */
function setIntent(ctx: Ctx, e: EnemyState): void {
  e.intent = pickIntent(ctx, e);
  delete e.heavy;
  const def = byId(ctx.c.enemies, e.enemyId);
  if (e.intent !== 'bite' || def.swarm || def.bossMove === 'double') return;
  if (ctx.rng.next() < (def.bossMove === 'charge' ? BALANCE.chargeChance : BALANCE.heavyChance)) e.heavy = true;
}

/** 動いている主は、身を守っている：1回の攻撃では深く入らない（止めれば通る。人間には付けない） */
export function bossGuarded(c: Content, e: EnemyState): boolean {
  const def = byId(c.enemies, e.enemyId);
  return !!def.isBoss && !def.human && e.intent !== 'stunned' && !e.dead;
}

/** 敵にダメージを与え、実際に通った分を返す */
function hurtEnemy(ctx: Ctx, e: EnemyState, dmg: number, cap: number): { dealt: number; cut: boolean } {
  const cut = bossGuarded(ctx.c, e) && dmg > cap;
  const dealt = cut ? cap : dmg;
  e.hp -= dealt;
  return { dealt, cut };
}

export function spawnEnemy(ctx: Ctx, cs: CombatState, enemyId: string, stun = 0): EnemyState {
  const def = byId(ctx.c.enemies, enemyId);
  if (!ctx.s.seenEnemies.includes(enemyId)) ctx.s.seenEnemies.push(enemyId);
  // 応え方：最初の手は種類ごとに決まり、残りは1体ごとに違う（GDD v0.5 8.2）
  const ans = def.echo?.answer;
  const pool = ans ? ans.pool.slice() : [];
  const answer = ans ? ans.fixed.slice() : [];
  while (ans && answer.length < ans.length && pool.length > 0) answer.push(pool.splice(ctx.rng.int(0, pool.length - 1), 1)[0] ?? 0);
  const e: EnemyState = {
    uid: cs.nextUid++,
    enemyId,
    hp: def.hp,
    intent: 'bite',
    stun,
    answered: 0,
    rage: 0,
    answer,
    known: 0,
    decoded: ctx.s.decoded.includes(enemyId),
    dead: false,
  };
  setIntent(ctx, e);
  cs.enemies.push(e);
  return e;
}

/** 戦闘の始まり方を決める（random は抽選）。探索中か・特性・災厄で変わる */
export function rollOpening(ctx: Ctx, start: CombatStart, exploring = false): CombatState['opening'] {
  const { s, c, rng } = ctx;
  let opening: CombatState['opening'];
  if (start === 'random') {
    const ambushUp = byId(c.calamities, s.calamityId).ambushUp;
    // 感染の末期は、エコーズに同類と見なされて不意打ちを受けにくい（GDD 6.3）
    const late = infectionStage(s) === 'late' ? 10 : 0;
    opening =
      rng.weighted<CombatState['opening']>([
        // ［先読み］：先制が増え、そのぶん「ふつう」が減る
        { value: 'first', weight: (exploring ? 35 : 30) + traitSum(s, c, 'firstStrike') },
        { value: 'normal', weight: Math.max(0, 50 - traitSum(s, c, 'firstStrike')) },
        { value: 'ambush', weight: Math.max(0, (exploring ? 15 : 20) + (ambushUp ? 10 : 0) - late) },
      ]) ?? 'normal';
  } else opening = start;
  // ［サバイバーの勘］・大塚の「修羅場慣れ」：不意打ちを防ぐ
  if (opening === 'ambush' && (hasTrait(s, c, 'dangerSense') || activeSkill(s, c, 'noAmbush'))) opening = 'normal';
  return opening;
}

/** 結果画面で比べるための、いまの自分のようす */
function snapshot(s: RunState): CombatBefore {
  return {
    hp: s.player.hp,
    mind: s.player.mind,
    despair: s.despair,
    infection: s.player.infection,
    conditions: s.player.conditions.map((x) => x.id),
    weapon: s.equipment.weapon?.itemId ?? null,
    armor: s.equipment.armor?.itemId ?? null,
    mates: s.companions.filter((x) => x.status === 'with').map((x) => x.id),
  };
}

/** 戦闘の始まりから直前のターンまでの出来事（古い順。最後が直前のターン） */
export function combatTurns(cs: CombatState): CombatTurn[] {
  // 決着がついたターンは番号が進まない。不意打ちだけで倒れたとき（まだ1ターンも動いていない）は始まりのまま
  return [...(cs.history ?? []), { round: cs.over && cs.history ? cs.round : cs.round - 1, lines: cs.roundLog }];
}

export function startCombat(
  ctx: Ctx,
  opts: { enemies: string[]; start: CombatStart; exploring?: boolean; stunRounds?: number; onWin?: string | null; raid?: boolean; indoor?: boolean; edge?: CombatEdge; open?: CombatOpen; voice?: string; hint?: boolean },
): void {
  const cs: CombatState = {
    round: 1,
    ...(opts.indoor ? { indoor: true } : {}),
    enemies: [],
    noise: 0,
    reinforcements: 0,
    nextUid: 1,
    restrained: false,
    offBalance: false,
    guard: false,
    aim: 0,
    roundLog: [],
    onWin: opts.onWin ?? null,
    bossFight: false,
    ...(opts.raid ? { raid: true } : {}),
    opening: 'normal',
    over: null,
    summary: [],
    before: snapshot(ctx.s),
  };
  ctx.s.combat = cs;
  ctx.s.flags['lastCombatReinforced'] = false;
  opts.enemies.forEach((id) => {
    const def = byId(ctx.c.enemies, id);
    if (def.isBoss) cs.bossFight = true;
    spawnEnemy(ctx, cs, id, opts.stunRounds ?? 0);
  });
  // 寄り道や決め手の手がかりで、主の応え方が1手分かっている（V1.0計画の9）
  const hinted = opts.hint ? cs.enemies.filter((e) => byId(ctx.c.enemies, e.enemyId).isBoss && e.answer.length > 0) : [];
  for (const e of hinted) e.known = Math.max(e.known, 1);
  if (opts.edge) applyEdge(cs, opts.edge);
  if (opts.voice) cs.voice = opts.voice;
  // 全員そろってから語る（同じ呼び方の相手が2人なら「A」「B」と呼び分けるため）
  cs.opening = rollOpening(ctx, opts.start, opts.exploring);
  const log = cs.roundLog;
  opts.enemies.forEach((id, i) => {
    const def = byId(ctx.c.enemies, id);
    const e = cs.enemies[i] as EnemyState;
    const who = enemyName(ctx, e);
    if (opts.enemies.indexOf(id) < i) {
      log.push(asFoe(tell(ctx, 'another', ctx.c.combatText.another, { enemy: who })));
    } else {
      // 影の場面のあとは、その続きの文にする（いつもの登場文は、はじめて姿を見る文なので話が食い違う）
      const own = i === 0 ? opts.open?.[cs.opening] : undefined;
      log.push(asFoe(own ? tell(ctx, 'open', [own], { who }) : tell(ctx, `${id}.open`, def.narration.open[cs.opening], { who })));
      // 声は、影の場面でもう聞いている（敵の欄にだけ出す）
      if (!opts.voice) log.push(asFoe(`${who}「${def.human ? (def.human.lines[0] ?? '……') : speechLine(ctx.s, ctx.c, e, 'meet')}」`));
    }
    if (e.stun > 0) log.push(asFoe(`${who}は、まだ動かない。`));
  });
  for (const e of hinted) {
    const known = byId(ctx.c.enemies, e.enemyId).narration.known;
    if (known) log.push(tell(ctx, `${e.enemyId}.known`, known, { who: enemyName(ctx, e) }));
    const first = byId(ctx.c.enemies, e.enemyId).echo?.answer.options[e.answer[0] ?? -1];
    log.push(`（手がかり：1手目は${first ?? ''}）`);
  }
  if (cs.edge) log.push(`（${EDGE_LABEL[cs.edge].name}：${EDGE_LABEL[cs.edge].note}）`);
  if (cs.opening === 'first') {
    // 先制：最初のターン、敵は動かない
    for (const e of cs.enemies) {
      e.stun = Math.max(e.stun, 1);
      e.intent = 'stunned';
    }
    log.push('（先制：最初のターン、敵は動かない）');
  } else if (cs.opening === 'ambush') {
    // 不意打ち：開始した瞬間に、敵が1回ずつ攻撃してくる
    log.push('（不意打ち：先に攻撃を受ける）');
    const outer = ctx.changes;
    ctx.changes = [];
    for (const e of cs.enemies) {
      if (e.stun > 0) continue;
      enemyBite(ctx, cs, e, log);
      if (ctx.s.player.hp <= 0) break;
    }
    ctx.changes = outer;
    if (ctx.s.player.hp <= 0 || ctx.s.player.mind <= 0) endCombat(ctx, cs, 'lose');
  }
  if (!cs.over) tellSigns(ctx, cs, log);
}

/** ターンの終わりに、次の動きを語る */
function tellSigns(ctx: Ctx, cs: CombatState, log: string[]): void {
  for (const e of alive(cs)) {
    const line = signLine(ctx, cs, e);
    if (line) log.push(asFoe(line, e));
  }
}

/** 残しておくターンの記録の数（セーブが大きくなりすぎないように） */
const MAX_TURN_LOG = 60;

// ---------------------------------------------------------------- 予約の検証

export interface ReserveCheck {
  ok: boolean;
  reason?: string;
}

/** 予約できるか（UIのボタンの有効・無効にも使う） */
export function canReserve(s: RunState, c: Content, queue: CombatAction[], next: CombatAction): ReserveCheck {
  const cs = s.combat;
  if (!cs || cs.over) return { ok: false, reason: '戦闘中ではない' };
  const def = ACTION_DEFS[next.action];
  const used = queue.reduce((sum, a) => sum + actionAp(s, c, a.action), 0);
  if (used + actionAp(s, c, next.action) > apMax(s, c)) return { ok: false, reason: 'APが足りない' };
  const target = next.target !== undefined ? cs.enemies.find((e) => e.uid === next.target && !e.dead) : undefined;
  if (def.needsTarget && !target) return { ok: false, reason: '相手がいない' };
  const restrainedBlock: CombatActionId[] = ['push', 'heal', 'eat', 'flee', 'guard'];
  if (cs.restrained && restrainedBlock.includes(next.action)) return { ok: false, reason: '掴まれていてできない' };
  const queued = (id: CombatActionId): number => queue.filter((a) => a.action === id).length;
  switch (next.action) {
    case 'attack':
    case 'strong': {
      if (!target) return { ok: false };
      if (next.action === 'strong' && s.player.conditions.some((x) => byId(c.conditions, x.id).noStrongAttack))
        return { ok: false, reason: '肋骨が痛んでできない' };
      if (next.action === 'strong' && queue.some((a) => GUARD_ACTIONS.includes(a.action))) return { ok: false, reason: '守りと強攻撃は組めない' };
      return { ok: true };
    }
    case 'guard':
    case 'push': {
      if (queued('strong') > 0) return { ok: false, reason: '守りと強攻撃は組めない' };
      return { ok: true };
    }
    case 'decoy': {
      const decoys = s.inventory.filter((e) => byId(c.items, e.itemId).category === 'decoy').reduce((n, e) => n + e.qty, 0);
      if (decoys <= queued('decoy')) return { ok: false, reason: '囮がない' };
      return { ok: true };
    }
    case 'throw': {
      if (cs.indoor) return { ok: false, reason: '屋内では投げられない' };
      const n = s.inventory.filter((e) => byId(c.items, e.itemId).category === 'throw').reduce((k, e) => k + e.qty, 0);
      if (n <= queued('throw')) return { ok: false, reason: '投げる物がない' };
      return { ok: true };
    }
    case 'heal': {
      const meds = s.inventory.filter((e) => byId(c.items, e.itemId).category === 'medical').reduce((n, e) => n + e.qty, 0);
      if (meds <= queued('heal')) return { ok: false, reason: '治療品がない' };
      return { ok: true };
    }
    case 'eat': {
      // どの料理かは itemId。UIのボタン判定で省かれているときは、何か1つあればよい
      const have = s.inventory.filter((e) => (next.itemId ? e.itemId === next.itemId : true) && eatable(c, e.itemId)).reduce((n, e) => n + e.qty, 0);
      const eaten = queue.filter((a) => a.action === 'eat' && (!next.itemId || a.itemId === next.itemId)).length;
      if (have <= eaten) return { ok: false, reason: '料理がない' };
      return { ok: true };
    }
    case 'shake':
      if (!cs.restrained) return { ok: false, reason: '掴まれていない' };
      return { ok: true };
    case 'observe':
      if (target && byId(c.enemies, target.enemyId).human) return { ok: false, reason: '人間には残響がない' };
      if (target && individualKnown(s, c, target) >= target.answer.length) return { ok: false, reason: 'もう分かっている' };
      return { ok: true };
    case 'talk':
      if (!target) return { ok: false };
      if (!byId(c.enemies, target.enemyId).human) return { ok: false, reason: '言葉は通じない' };
      if (!talkReady(c, target)) return { ok: false, reason: 'まだ聞く耳を持たない' };
      return { ok: true };
    case 'answer': {
      if (!target) return { ok: false };
      if (byId(c.enemies, target.enemyId).human) return { ok: false, reason: '人間には残響がない' };
      if (target.answered + queue.filter((a) => a.action === 'answer' && a.target === target.uid).length >= MAX_ANSWERS)
        return { ok: false, reason: 'もう通じない' };
      // UIのボタン判定では順番がまだないので、順番の中身は実行時に確かめる
      if (next.sequence) {
        const ans = byId(c.enemies, target.enemyId).echo?.answer;
        if (!ans) return { ok: false };
        if (next.sequence.length !== ans.length || next.sequence.some((i) => i < 0 || i >= ans.options.length))
          return { ok: false, reason: '応え方の数が合わない' };
      }
      return { ok: true };
    }
    case 'ask': {
      const st = s.companions.find((x) => x.id === next.companionId);
      if (!st || st.status !== 'with') return { ok: false, reason: '同行していない' };
      if ((cs.asked ?? []).includes(st.id) || queue.some((a) => a.action === 'ask' && a.companionId === st.id))
        return { ok: false, reason: 'この戦闘ではもう頼んだ' };
      const req = companionDef(c, st.id).request;
      if (!req) return { ok: false, reason: '頼めない' };
      if (st.fear >= ASK_REFUSE_FEAR) return { ok: false, reason: '怖がって動けない' };
      const needsEnemy = req.effect.type !== 'heal';
      if (needsEnemy && !target) return { ok: false, reason: '相手がいない' };
      if (target && req.effect.type === 'intimidate') {
        const d = byId(c.enemies, target.enemyId);
        if (!d.human) return { ok: false, reason: 'エコーズには効かない' };
        if (d.isBoss) return { ok: false, reason: '主には効かない' };
      }
      if (target && req.effect.type === 'listen' && !byId(c.enemies, target.enemyId).echo) return { ok: false, reason: '人間には残響がない' };
      return { ok: true };
    }
    case 'flee':
      if (cs.bossFight) return { ok: false, reason: 'ここからは逃げられない' };
      if (queued('flee') > 0) return { ok: false };
      return { ok: true };
    default:
      return { ok: true };
  }
}

// ---------------------------------------------------------------- 実行

function addNoise(ctx: Ctx, cs: CombatState, value: number): void {
  if (value === 0) return;
  let v = value;
  if (v >= 2) {
    const cal = byId(ctx.c.calamities, ctx.s.calamityId);
    v = Math.max(1, v - cal.noiseReduce);
  }
  cs.noise = Math.max(0, Math.min(10, cs.noise + v));
}

/** 語りとダメージの知らせで使う名前（「帰宅者」「帰宅者A」） */
function enemyName(ctx: Ctx, e: EnemyState): string {
  const cs = ctx.s.combat;
  return cs ? whoOf(ctx.c, cs, e) : byId(ctx.c.enemies, e.enemyId).name;
}

function alive(cs: CombatState): EnemyState[] {
  return cs.enemies.filter((e) => !e.dead);
}

/** 群体の噛みつき回数：体力が減るほど少なくなる（GDD 8.3） */
export function swarmAttacks(c: Content, e: EnemyState): number {
  const def = byId(c.enemies, e.enemyId);
  if (!def.swarm) return 1;
  return Math.max(1, Math.ceil((Math.max(0, e.hp) / def.hp) * def.swarm));
}

/** このターンの噛みつきの回数（主の動きの分も入れる）。画面の予兆にも出す */
export function biteCount(c: Content, cs: CombatState, e: EnemyState): number {
  const def = byId(c.enemies, e.enemyId);
  const n = swarmAttacks(c, e);
  switch (def.bossMove) {
    case 'double':
      return n + 1;
    // 半分に減るまで、2ターンごとに1回ずつ増える（2回まで）
    case 'growing':
      return e.hp * 2 > def.hp ? n + Math.min(2, Math.floor((cs.round - 1) / 2)) : n;
    case 'noisy':
      return n + (cs.noise >= 6 ? 2 : cs.noise >= 3 ? 1 : 0);
    default:
      return n;
  }
}

/** 命中は感覚（PER）、ダメージは筋力（STR）で補正する（GDD 5.1） */
function playerHitMod(ctx: Ctx): number {
  const { s, c } = ctx;
  return checkMod(s, c, 'PER') + conditionHitMod(s, c);
}

/** 筋力によるダメージの上乗せ：5を超えた分の半分（切り捨て） */
const strengthBonus = (s: RunState, c: Content): number => Math.max(0, Math.floor((effectiveStat(s, c, 'STR') - 5) / 2));
const STRONG_RATE = 1.8;
const scaled = (base: number, strong: boolean): number => (strong ? Math.floor(base * STRONG_RATE) : base);

/** 武器のダメージの幅（最小、最大）。画面には「4〜11」のように出す */
export function weaponRange(s: RunState, c: Content, strong: boolean): [number, number] {
  const [lo, hi] = diceRange(weaponOf(s, c).damage);
  const plus = strengthBonus(s, c);
  const meal = mealValue(s, c, 'power');
  return [scaled(lo + plus, strong) + meal, scaled(hi + plus, strong) + meal];
}

/** 1d10＋補正 ≧ 目標値（出目1は必ず失敗） */
function d10(ctx: Ctx, mod: number, target: number): boolean {
  const r = ctx.rng.int(1, 10);
  return r !== 1 && r + mod >= target;
}

/** 攻撃の判定：出目10は、必ず当たって会心の一撃になる */
function hitRoll(ctx: Ctx, mod: number): 'miss' | 'hit' | 'crit' {
  const r = ctx.rng.int(1, 10);
  if (r === 10) return 'crit';
  return r !== 1 && r + mod >= HIT_TARGET ? 'hit' : 'miss';
}

function wearWeapon(ctx: Ctx, log: string[]): void {
  const w = ctx.s.equipment.weapon;
  if (!w || w.durability === undefined) return;
  w.durability -= 1;
  if (w.durability <= 0) {
    log.push(tell(ctx, 'weaponBreak', ctx.c.combatText.weaponBreak, { item: byId(ctx.c.items, w.itemId).name }));
    ctx.s.equipment.weapon = null;
  }
}

/** 掴んでいた敵がいなくなったら、腕が離れる */
function releaseGrab(ctx: Ctx, e: EnemyState, log: string[]): void {
  const cs = ctx.s.combat;
  if (!cs || !cs.restrained || cs.grabber !== e.uid) return;
  cs.restrained = false;
  log.push(tell(ctx, 'release', ctx.c.combatText.release));
}

function killEnemy(ctx: Ctx, e: EnemyState, log: string[]): void {
  e.dead = true;
  e.intent = 'left';
  tally(ctx.s, 'kills');
  tally(ctx.s, byId(ctx.c.enemies, e.enemyId).human ? 'humans' : 'echoes');
  const cs = ctx.s.combat;
  if (cs) cs.felled = [...(cs.felled ?? []), e.uid];
  // 応えられた相手は穏やかに、そうでない相手は言いかけで途切れる
  say(ctx, e, e.calm ? 'fallCalm' : 'fall', log);
  log.push(asFoe(tell(ctx, `${e.enemyId}.fall`, byId(ctx.c.enemies, e.enemyId).narration.fall, { who: enemyName(ctx, e) }), e));
  releaseGrab(ctx, e, log);
  // 人を殺した重さ（P4後半③）
  if (byId(ctx.c.enemies, e.enemyId).human) {
    changeMind(ctx, -HUMAN_KILL_MIND);
    changeDespair(ctx, HUMAN_KILL_DESPAIR);
    log.push(tell(ctx, 'killed', ctx.c.combatText.killed), `（精神力−${HUMAN_KILL_MIND}）`);
  }
}

/** 人間が戦いから去る（話して退かせた・逃げ出した）。倒したことにはならないが、経験値は入る。
 *  クエストの主を説得したときは、旗 talked_<敵のid> を立てる（勝利後の場面で文を分けるため） */
function humanLeaves(ctx: Ctx, e: EnemyState, text: string, log: string[]): void {
  e.dead = true;
  e.gone = true;
  e.intent = 'left';
  log.push(asFoe(text.replaceAll('{who}', enemyName(ctx, e))));
  releaseGrab(ctx, e, log);
  if (byId(ctx.c.enemies, e.enemyId).isBoss) ctx.s.flags[`talked_${e.enemyId}`] = true;
}

function playerAction(ctx: Ctx, cs: CombatState, a: CombatAction, log: string[]): void {
  const { s, c, rng } = ctx;
  const target = a.target !== undefined ? cs.enemies.find((e) => e.uid === a.target && !e.dead) : undefined;
  const def = ACTION_DEFS[a.action];
  if (def.needsTarget && !target) {
    log.push(`（${def.label}：相手がいない）`);
    return;
  }
  const weapon = weaponOf(s, c);
  const t = c.combatText;
  const who = target ? whoOf(c, cs, target) : '';
  switch (a.action) {
    case 'attack':
    case 'strong': {
      if (!target) return;
      const strong = a.action === 'strong';
      const aimed = cs.aim > 0;
      const mod = playerHitMod(ctx) + weapon.accuracy + traitAccuracy(s, c) + cs.aim - (cs.restrained ? 2 : 0);
      cs.aim = 0;
      addNoise(ctx, cs, weapon.noise + (strong ? 1 : 0));
      const roll = hitRoll(ctx, mod);
      if (roll !== 'miss') {
        const raw = scaled(rollDice(ctx, weapon.damage) + strengthBonus(s, c), strong) + mealValue(s, c, 'power');
        const dmg = Math.max(1, (roll === 'crit' ? Math.floor(raw * BALANCE.crit) : raw) - (byId(c.enemies, target.enemyId).human?.armor ?? 0));
        const before = target.hp;
        const { dealt, cut } = hurtEnemy(ctx, target, dmg, BALANCE.bossGuard[weapon.weight] + (strong ? BALANCE.bossGuardStrong : 0));
        log.push(attackLine(ctx, who, strong ? 'strong' : 'hit'));
        const own = byId(c.enemies, target.enemyId).narration.guarded;
        if (cut) log.push(own ? tell(ctx, `${target.enemyId}.guarded`, own, { who }) : tell(ctx, 'guarded', t.guarded, { who }));
        else if (roll === 'crit') log.push(tell(ctx, 'crit', t.crit, { who }));
        log.push(`（${enemyName(ctx, target)}に${dealt}ダメージ${cut ? '：動いているあいだは、深く入らない' : ''}）`);
        sayHurt(ctx, target, before, log);
        react(ctx, target, before, log);
        wearWeapon(ctx, log);
        // 叫ぶ敵は、狙って当てると喉を打たれて叫べなくなる（GDD 8.4 叫び手）
        if (aimed && !target.silenced && byId(c.enemies, target.enemyId).screamNoise && target.hp > 0) {
          target.silenced = true;
          log.push(tell(ctx, 'throat', t.throat, { who }), '（もう叫べない）');
        }
        if (target.hp <= 0) killEnemy(ctx, target, log);
      } else {
        if (strong) {
          cs.offBalance = true;
          log.push(tell(ctx, 'strongMiss', t.strongMiss, { who }), '（外れた・次のターンのAP−2）');
        } else log.push(attackLine(ctx, who, 'miss'), '（外れた）');
      }
      return;
    }
    case 'push': {
      if (!target) return;
      addNoise(ctx, cs, 1);
      // 長柄の武器ほど突き飛ばしやすい（pushBonus は1につき+2）
      if (d10(ctx, checkMod(s, c, 'STR') + weapon.pushBonus * 2 + traitSum(s, c, 'pushBonus'), PUSH_TARGET)) {
        const before = target.hp;
        target.hp -= PUSH_DAMAGE;
        target.stun = Math.max(target.stun, 1);
        target.intent = 'stunned';
        cs.restrained = false;
        log.push(tell(ctx, 'push', t.push, { who }), `（${who}に${PUSH_DAMAGE}ダメージ）`);
        if (target.hp > 0) log.push(asFoe(tell(ctx, 'pushed', t.pushed, { who }), target), asFoe('（次の攻撃は空振り）', target));
        sayHurt(ctx, target, before, log);
        if (target.hp <= 0) killEnemy(ctx, target, log);
      } else {
        log.push(tell(ctx, 'pushFail', t.pushFail, { who }), '（突き飛ばせなかった）');
      }
      return;
    }
    case 'guard':
      cs.guard = true;
      log.push(tell(ctx, 'guard', t.guard), '（このターンのダメージ半分）');
      return;
    case 'aim':
      cs.aim = Math.min(4, cs.aim + 2);
      log.push(tell(ctx, 'aim', t.aim, { who: who || '相手' }), '（次の攻撃の命中+2）');
      return;
    case 'decoy': {
      if (!target) return;
      const entry = s.inventory.find((e) => byId(c.items, e.itemId).category === 'decoy');
      if (!entry) {
        log.push('（囮がない）');
        return;
      }
      const item = byId(c.items, entry.itemId);
      removeItem(ctx, entry.itemId, 1);
      target.stun = Math.max(target.stun, item.decoy?.rounds ?? 1);
      target.intent = 'stunned';
      if (cs.restrained) cs.restrained = false;
      cs.noise = Math.max(0, cs.noise - 2);
      log.push(tell(ctx, 'decoy', t.decoy, { item: item.name }), '（騒音−2）');
      log.push(asFoe(tell(ctx, 'lured', t.lured, { who }), target), asFoe(`（${who}は動かない）`, target));
      return;
    }
    case 'throw': {
      const entry = s.inventory.find((e) => byId(c.items, e.itemId).category === 'throw');
      if (!entry || cs.indoor) {
        log.push('（投げる物がない）');
        return;
      }
      const item = byId(c.items, entry.itemId);
      const hit = item.throw ?? { damage: 0, noise: 0 };
      removeItem(ctx, entry.itemId, 1);
      log.push(tell(ctx, 'throw', t.throw, { item: item.name }));
      for (const e of alive(cs)) {
        // 火は、身を守っている主にもふつうに通る
        e.hp -= hit.damage;
        log.push(`（${enemyName(ctx, e)}に${hit.damage}ダメージ）`);
        if (e.hp <= 0) killEnemy(ctx, e, log);
      }
      const before = cs.noise;
      addNoise(ctx, cs, hit.noise);
      log.push(`（騒音+${cs.noise - before}）`);
      return;
    }
    case 'heal': {
      const entry = s.inventory.find((e) => byId(c.items, e.itemId).category === 'medical');
      if (!entry) {
        log.push('（治療品がない）');
        return;
      }
      const hpBefore = s.player.hp;
      useItemEffect(ctx, entry.itemId);
      removeItem(ctx, entry.itemId, 1);
      log.push(tell(ctx, 'heal', t.heal, { item: byId(c.items, entry.itemId).name }), `（体力+${s.player.hp - hpBefore}）`);
      return;
    }
    case 'eat': {
      const entry = s.inventory.find((e) => eatable(c, e.itemId) && (!a.itemId || e.itemId === a.itemId));
      if (!entry) {
        log.push('（料理がない）');
        return;
      }
      const [hp, mind] = [s.player.hp, s.player.mind];
      useItemEffect(ctx, entry.itemId);
      removeItem(ctx, entry.itemId, 1);
      const got = [s.player.hp > hp && `体力+${s.player.hp - hp}`, s.player.mind > mind && `精神力+${s.player.mind - mind}`].filter(Boolean);
      log.push(tell(ctx, 'eat', t.eat, { item: byId(c.items, entry.itemId).name }), `（${got.join('、') || '変わらない'}）`);
      return;
    }
    case 'shake': {
      if (!cs.restrained) return;
      addNoise(ctx, cs, 1);
      // 力ずくでも、身をよじってでも抜け出せる（筋力か敏捷の高いほう）。防咬手袋なら有利
      const glove = s.equipment.armor ? (byId(c.items, s.equipment.armor.itemId).armor?.shakeBonus ?? 0) : 0;
      if (d10(ctx, Math.max(checkMod(s, c, 'STR'), checkMod(s, c, 'AGI')) + glove, HIT_TARGET)) {
        cs.restrained = false;
        log.push(tell(ctx, 'shake', t.shake), '（振りほどいた）');
      } else log.push(tell(ctx, 'shakeFail', t.shakeFail), '（掴まれたまま）');
      return;
    }
    case 'talk': {
      if (!target) return;
      const h = byId(c.enemies, target.enemyId).human;
      if (!h) return;
      log.push(tell(ctx, 'talk', t.talk, { who }));
      if (d10(ctx, checkMod(s, c, 'CHA'), h.talkDifficulty)) humanLeaves(ctx, target, h.talkText, log);
      else log.push(asFoe(h.talkFailText.replaceAll('{who}', who)));
      return;
    }
    case 'observe': {
      if (!target) return;
      const enemy = byId(c.enemies, target.enemyId);
      if (!enemy.echo) return;
      const mod = checkMod(s, c, 'PER') + conditionDecodeMod(s, c) + infectionDecodeMod(s) + traitSum(s, c, 'decodeBonus') + companionDecodeBonus(s, c);
      if (d10(ctx, mod, enemy.echo.decodeDifficulty)) {
        const wasDecoded = s.decoded.includes(enemy.id);
        const opt = revealStep(ctx, target);
        if (opt === null) return;
        const hint = enemy.narration.hints?.[opt];
        // 様子を語ってから、分かった手を知らせる
        log.push(tell(ctx, 'observe', t.observe, { who }));
        log.push(asFoe(tell(ctx, `${enemy.id}.hint${opt}`, hint ? [hint] : [], { who }), target), `（${target.known}手目が分かった：${enemy.echo.answer.options[opt] ?? ''}）`);
        if (!wasDecoded && s.decoded.includes(enemy.id)) {
          for (const e of cs.enemies) if (e.enemyId === enemy.id) e.decoded = true;
          log.push(`${meOf(s, c)}は、${who}の正体に気づいた。`, asFoe(enemy.echo.revealText, target));
        }
      } else {
        const said = mutterLine(s, c, target, rng.int(0, enemy.echo.speech.murmur.length - 1));
        log.push(tell(ctx, 'observe', t.observe, { who }), asFoe(`${who}「${said}」`, target), tell(ctx, 'observeFail', t.observeFail));
      }
      return;
    }
    case 'answer': {
      if (!target) return;
      const enemy = byId(c.enemies, target.enemyId);
      if (!enemy.echo) return;
      const w = enemy.echo.weakness;
      const ans = enemy.echo.answer;
      if (target.answered >= MAX_ANSWERS) {
        log.push(tell(ctx, 'noEffect', t.noEffect, { who }), '（応えられるのは、1体に2回まで）');
        return;
      }
      const seq = a.sequence ?? [];
      const n = enemy.narration;
      // 相手の台詞 → 応えた → 1手目・2手目… → 相手の様子、の順に語る（合っていたかは、最後にまとめて分かる）
      log.push(asFoe(`${who}「${currentSpeech(s, c, target).text}」`, target), tell(ctx, 'answer', t.answer, { who }));
      seq.forEach((i, k) => log.push(`${k + 1}手目　${ans.options[i] ?? '……'}`));
      const correct = seq.length === target.answer.length && seq.every((v, i) => v === target.answer[i]);
      if (!correct) {
        // 失敗：激昂して攻撃力が上がり、すぐに襲ってくる（GDD v0.5 8.2）
        target.rage = Math.min(MAX_RAGE, target.rage + 2);
        target.stun = 0;
        target.intent = 'bite';
        delete target.heavy;
        target.calm = false;
        log.push(asFoe(tell(ctx, `${enemy.id}.wrong`, n.wrong, { who }), target));
        say(ctx, target, 'wrong', log);
        log.push(asFoe(`（${who}が激昂した：攻撃力+${target.rage}）`, target));
        return;
      }
      target.answered++;
      target.stun = Math.max(target.stun, w.stunRounds);
      target.intent = 'stunned';
      cs.restrained = false;
      target.calm = true;
      // 去っていく相手は、最後の言葉を残してから離れる
      if (w.leaves) say(ctx, target, 'right', log);
      log.push(asFoe(tell(ctx, `${enemy.id}.answered`, n.answered, { who }), target));
      if (!w.leaves) say(ctx, target, 'right', log);
      if (!w.leaves) log.push(asFoe(`（${who}は${target.stun}ターン動かない）`, target));
      if (w.leaves) {
        // 応えると、戦闘から離れていく（倒したことにはならない）
        target.dead = true;
        target.gone = true;
        target.intent = 'left';
      }
      // 正解した1体の応え方は全部分かる。種類としては、決まった手（正体）だけを覚える
      target.known = target.answer.length;
      if ((s.echoKnown[enemy.id] ?? 0) < ans.fixed.length) {
        s.echoKnown[enemy.id] = ans.fixed.length;
        if (!s.decoded.includes(enemy.id)) s.decoded.push(enemy.id);
        for (const e of cs.enemies) if (e.enemyId === enemy.id) e.decoded = true;
      }
      if (w.noiseDelta !== 0) cs.noise = Math.max(0, cs.noise + w.noiseDelta);
      if (w.mindCost > 0) {
        const before = s.player.mind;
        changeMind(ctx, -w.mindCost);
        if (before !== s.player.mind) log.push(`（精神力−${before - s.player.mind}）`);
      }
      return;
    }
    case 'ask': {
      const st = s.companions.find((x) => x.id === a.companionId && x.status === 'with');
      if (!st) {
        log.push('（頼める仲間がいない）');
        return;
      }
      const cdef = companionDef(c, st.id);
      const req = cdef.request;
      if (!req) return;
      const eff = req.effect;
      if (eff.type !== 'heal' && !target) {
        log.push(`（${cdef.name}に頼む：相手がいない）`);
        return;
      }
      cs.asked = [...(cs.asked ?? []), st.id];
      const name = target ? enemyName(ctx, target) : '';
      const ok = rng.int(1, 100) <= askPercent(st);
      if (eff.type === 'shout') addNoise(ctx, cs, eff.noise);
      if (eff.type === 'attack') addNoise(ctx, cs, eff.noise ?? 0);
      log.push(tell(ctx, 'ask', t.ask, { item: cdef.name }));
      log.push((ok ? req.successText : req.failText).replaceAll('{enemy}', name).replaceAll('{me}', meOf(s, c)));
      if (ok) {
        if (eff.type === 'attack' && target) {
          const { dealt } = hurtEnemy(ctx, target, eff.damage, BALANCE.bossGuard.normal);
          log.push(`（${name}に${dealt}ダメージ）`);
          if (target.hp <= 0) killEnemy(ctx, target, log);
        } else if (eff.type === 'shout' && target) {
          target.stun = Math.max(target.stun, eff.stunRounds);
          target.intent = 'stunned';
          log.push(asFoe(`（${name}は${eff.stunRounds}ターン動かない）`, target));
        } else if (eff.type === 'heal') {
          const before = s.player.hp;
          changeHp(ctx, eff.hp);
          log.push(`（体力+${s.player.hp - before}）`);
        } else if (eff.type === 'intimidate' && target) {
          humanLeaves(ctx, target, tell(ctx, 'askFled', t.askFled, { enemy: name }), log);
        } else if (eff.type === 'listen' && target) {
          const echo = byId(c.enemies, target.enemyId).echo;
          const opt = revealStep(ctx, target);
          const hint = opt === null ? null : byId(c.enemies, target.enemyId).narration.hints?.[opt];
          if (echo && opt !== null) log.push(asFoe(tell(ctx, `${target.enemyId}.hint${opt}`, hint ? [hint] : [], { who }), target), `（${target.known}手目が分かった：${echo.answer.options[opt] ?? ''}）`);
          else log.push(tell(ctx, 'askKnown', t.askKnown, { who }));
        }
        changeTrust(ctx, st, ASK_TRUST);
      }
      changeFear(ctx, st, ASK_FEAR);
      // 頼んだ仲間は、前に出たぶん噛まれるおそれがある（GDD 12.1、C50）
      // 人間は噛まないので、感染者がいるときだけ
      const infected = cs.enemies.some((e) => !byId(c.enemies, e.enemyId).human);
      if (rng.next() < req.biteChance && infected) {
        const near = target && !target.dead && !byId(c.enemies, target.enemyId).human;
        log.push(tell(ctx, 'askBitten', t.askBitten[near ? 'near' : 'after'], { item: cdef.name, enemy: name }));
        const shown = ctx.changes.length;
        biteCompanion(ctx, st.id);
        ctx.changes.length = shown; // 上の文で知らせたので、結果の行には重ねない
      }
      return;
    }
    case 'flee': {
      if (cs.bossFight || cs.restrained) {
        log.push('（逃げられない）');
        return;
      }
      addNoise(ctx, cs, 1);
      const living = alive(cs);
      // 全員が全力で走ってくるので、逃げるのは難しい。敵が止まっていれば有利
      const allStopped = living.every((e) => e.intent === 'stunned');
      const enemyBonus = Math.max(0, ...living.map((e) => byId(c.enemies, e.enemyId).fleeBonus ?? 0));
      const mod = checkMod(s, c, 'AGI') + (allStopped ? 3 : 0) + enemyBonus + conditionFleeMod(s, c) + traitSum(s, c, 'fleeBonus') + (cs.edge === 'sprained' ? SPRAINED_FLEE : 0);
      if (d10(ctx, mod, FLEE_TARGET)) {
        cs.over = 'fled';
        const place = cs.indoor ? 'indoor' : byId(c.calamities, s.calamityId).noiseReduce > 0 ? 'rain' : 'outdoor';
        log.push(tell(ctx, 'flee', t.flee[place]));
      } else {
        log.push(tell(ctx, 'fleeFail', t.fleeFail), '（逃げられなかった）');
        const biter = living.find((e) => e.intent !== 'stunned');
        if (biter) enemyBite(ctx, cs, biter, log);
      }
      return;
    }
  }
}

/** 戦闘中に食べられる料理か（しばらく効く料理は、落ち着いた所でしか食べられない） */
export const eatable = (c: Content, itemId: string): boolean => {
  const d = byId(c.items, itemId);
  return !!d.dish && !d.use?.meal;
};

/** 治療・食事のアイテム効果（体力・精神力・状態の回復） */
export function useItemEffect(ctx: Ctx, itemId: string): void {
  const { s, c } = ctx;
  const item = byId(c.items, itemId);
  const use = item.use;
  if (!use) return;
  if (item.dish) tally(s, 'dishes');
  // 治療品は特性・仲間の上乗せ、料理は千鶴がいると2倍
  const mult = item.dish ? dishMultiplier(s, c) : item.category === 'food' ? 1 : 1 + healBonusPercent(s, c) / 100;
  if (use.hp) changeHp(ctx, Math.floor(use.hp * mult));
  if (use.mind) changeMind(ctx, item.dish ? use.mind * mult : use.mind);
  if (use.meal) {
    const minutes = mult > 1 ? MEAL_MINUTES_LONG : MEAL_MINUTES;
    s.player.meal = { itemId, until: s.clock + minutes };
    ctx.changes.push(`${use.meal.label}が効いている（${minutes / 60}時間）`);
  }
  if (use.fear) fearAll(ctx, use.fear);
  // 温かい物を口にすると、悪い夢が遠のく
  if (item.dish && hasCondition(s, 'nightmare')) removeCondition(ctx, 'nightmare');
  if (use.suppress && s.player.infection !== null) {
    s.player.suppressedUntil = Math.max(s.player.suppressedUntil, s.clock) + use.suppress;
    ctx.changes.push(`感染の進行が止まった（${use.suppress / 60}時間）`);
  }
  for (const id of use.cures ?? []) if (hasCondition(s, id)) removeCondition(ctx, id);
  if (use.light) {
    s.player.lightUntil = Math.max(s.player.lightUntil ?? 0, s.clock) + use.light;
    ctx.changes.push(`明かりを灯した（${use.light / 60}時間、夜の不利がない）`);
  }
  const w = s.equipment.weapon;
  if (use.repairWeapon && w) {
    const max = byId(c.items, w.itemId).durability;
    if (max !== undefined) {
      w.durability = max;
      ctx.changes.push(`${byId(c.items, w.itemId).name}を直した（耐久${max}）`);
    }
  }
}

function enemyBite(ctx: Ctx, cs: CombatState, e: EnemyState, log: string[]): void {
  const { s, c } = ctx;
  const def = byId(c.enemies, e.enemyId);
  let dmg = def.power + e.rage + (cs.restrained ? 2 : 0);
  const armor = s.equipment.armor;
  let broke = '';
  const armored = !!armor && (byId(c.items, armor.itemId).armor?.biteReduce ?? 0) > 0;
  if (armor) {
    dmg -= byId(c.items, armor.itemId).armor?.biteReduce ?? 0;
    if (armor.durability !== undefined) {
      armor.durability -= 1;
      if (armor.durability <= 0) {
        broke = byId(c.items, armor.itemId).name;
        s.equipment.armor = null;
      }
    }
  }
  // 前ぶれのあった大きな一撃
  if (e.heavy && e.intent === 'bite') dmg = Math.floor(dmg * (def.bossMove === 'charge' ? BALANCE.charge : BALANCE.heavy));
  // 構えていれば、最後に半分（端数切り捨て、最低1）
  if (cs.guard) dmg = Math.floor(dmg / 2);
  dmg = Math.max(1, dmg);
  // 掴まれている → 構えている → 防具がある → それ以外、の順に、いちばん合う文を選ぶ
  const how = cs.restrained ? 'held' : cs.guard ? 'guard' : armored ? 'armor' : 'any';
  log.push(asFoe(tell(ctx, `${e.enemyId}.bite.${how}`, def.narration.bite[how], { who: enemyName(ctx, e), item: armor ? byId(c.items, armor.itemId).name : '' }), e));
  if (broke) log.push(tell(ctx, 'armorBreak', c.combatText.armorBreak, { item: broke }));
  const before = s.player.hp;
  const calm = s.player.mind;
  const fed = s.player.meal;
  if (def.damageType !== 'mind') changeHp(ctx, -dmg);
  // 群れは何度も噛むので、1回ごとの精神力は1
  if (def.damageType !== 'hp') changeMind(ctx, -(def.swarm ? 1 : (def.mindPower ?? BALANCE.mindLoss)));
  log.push(asFoe(`（${meOf(s, c)}の体力−${before - s.player.hp}${s.player.mind < calm ? `、精神力−${calm - s.player.mind}` : ''}）`, e));
  if (fed && !s.player.meal) log.push(tell(ctx, 'endure', c.combatText.endure, { item: byId(c.items, fed.itemId).use?.meal?.label ?? '' }), '（倒れずに、こらえた）');
  // 噛まれると感染することがある（GDD 6.3）。防具があると半分。人間は噛まない
  if (!def.human && def.damageType !== 'mind' && s.player.hp > 0) infectionCheck(ctx, armored ? BITE_INFECT_CHANCE / 2 : BITE_INFECT_CHANCE, log);
}

function enemyAct(ctx: Ctx, cs: CombatState, e: EnemyState, log: string[]): void {
  const { s, c, rng } = ctx;
  const def: EnemyDef = byId(c.enemies, e.enemyId);
  // 人間は、追い詰められると逃げ出す（ボスは逃げない）
  const h = def.human;
  const n = def.narration;
  const who = enemyName(ctx, e);
  if (h && !def.isBoss && e.intent !== 'left' && e.hp <= def.hp * h.fleeBelow && rng.next() < HUMAN_FLEE_CHANCE) {
    humanLeaves(ctx, e, h.fleeText, log);
    return;
  }
  switch (e.intent) {
    case 'left':
      return;
    case 'stunned':
      log.push(asFoe(tell(ctx, `${e.enemyId}.${e.calm ? 'calm' : 'still'}`, (e.calm && n.calm) || n.still, { who }), e));
      return;
    case 'echo': {
      const lines = h?.lines ?? def.echo?.speech.murmur ?? [];
      const i = rng.int(0, lines.length - 1);
      log.push(asFoe(`${who}「${h ? (lines[i] ?? '……') : mutterLine(s, c, e, i)}」`, e));
      if (def.damageType !== 'hp') {
        const before = s.player.mind;
        changeMind(ctx, -(def.mindPower ?? BALANCE.mindLoss));
        if (before !== s.player.mind) log.push(asFoe(`（${meOf(s, c)}の精神力−${before - s.player.mind}）`, e));
      }
      return;
    }
    case 'knock':
      addNoise(ctx, cs, 1);
      log.push(asFoe(tell(ctx, `${e.enemyId}.knock`, n.knock, { who }), e), asFoe('（騒音+1）', e));
      return;
    case 'grab': {
      if (d10(ctx, Math.max(checkMod(s, c, 'STR'), checkMod(s, c, 'AGI')) + (cs.guard ? 3 : 0), GRAB_RESIST_TARGET)) log.push(tell(ctx, `${e.enemyId}.grabMiss`, n.grabMiss, { who }));
      else {
        cs.restrained = true;
        cs.grabber = e.uid;
        log.push(asFoe(tell(ctx, `${e.enemyId}.grab`, n.grab, { who }), e), asFoe('（掴まれた：逃げる・突き飛ばすができない）', e));
        // 略奪者は、掴んだすきに素材を1つ奪っていく
        if (h?.robs) {
          const owned = Object.keys(s.materials).filter((id) => (s.materials[id] ?? 0) > 0).sort();
          const id = owned.length > 0 ? owned[rng.int(0, owned.length - 1)] : undefined;
          if (id) {
            addMaterial(ctx, id, -1);
            log.push(`${byId(c.materials, id).name}を1つ奪われた。`);
          }
        }
      }
      return;
    }
    case 'bite': {
      const times = biteCount(c, cs, e);
      for (let i = 0; i < times && s.player.hp > 0; i++) {
        // 1ターンに何度も来る主は、2回めの前に、その主の動きを語る
        if (i === 1 && def.bossMove && n.move) log.push(asFoe(tell(ctx, `${e.enemyId}.move`, n.move, { who }), e));
        enemyBite(ctx, cs, e, log);
      }
      return;
    }
  }
}

/** 傷をふさぐ主：動けるあいだ、3ターンごとに体力が戻る */
function mendAct(ctx: Ctx, cs: CombatState, e: EnemyState, log: string[]): void {
  const def = byId(ctx.c.enemies, e.enemyId);
  if (def.bossMove !== 'mending' || e.dead || e.intent === 'stunned' || cs.round % 3 !== 0) return;
  const back = Math.min(BALANCE.mend, def.hp - e.hp);
  if (back <= 0) return;
  e.hp += back;
  if (def.narration.move) log.push(asFoe(tell(ctx, `${e.enemyId}.move`, def.narration.move, { who: enemyName(ctx, e) }), e));
  log.push(asFoe(`（${enemyName(ctx, e)}の体力が${back}戻った）`, e));
}

/** 近くにいるだけで精神力を削る敵（止められている・喉を打たれたときは削らない） */
function auraAct(ctx: Ctx, e: EnemyState, log: string[]): void {
  const n = byId(ctx.c.enemies, e.enemyId).mindAura ?? 0;
  if (n <= 0 || e.dead || e.gone || e.silenced || e.intent === 'stunned' || e.intent === 'left') return;
  const before = ctx.s.player.mind;
  changeMind(ctx, -n);
  if (before !== ctx.s.player.mind) log.push(asFoe(`（${meOf(ctx.s, ctx.c)}の精神力−${before - ctx.s.player.mind}）`, e));
}

/** 叫ぶ敵：動けるあいだ、毎ラウンド騒音が増える（止められている・喉を打たれたときは叫ばない） */
function screamAct(ctx: Ctx, cs: CombatState, e: EnemyState, log: string[]): void {
  const n = byId(ctx.c.enemies, e.enemyId).screamNoise ?? 0;
  if (n <= 0 || e.dead || e.gone || e.silenced || e.intent === 'stunned' || e.intent === 'left') return;
  const before = cs.noise;
  addNoise(ctx, cs, n);
  log.push(asFoe(`${enemyName(ctx, e)}の叫び声が響きわたる。`, e), asFoe(`（騒音+${cs.noise - before}）`, e));
}

/** 戦闘の結末と、見出しに出す敵を決める。主がいればその主、いなければ最後に倒した敵 */
function combatEnding(c: Content, cs: CombatState): Pick<CombatResult, 'end' | 'enemyId' | 'others'> {
  const def = (e: EnemyState): EnemyDef => byId(c.enemies, e.enemyId);
  const last = <T>(a: T[]): T | undefined => a[a.length - 1];
  const felled = (cs.felled ?? []).flatMap((uid) => cs.enemies.filter((e) => e.uid === uid));
  const gone = cs.enemies.filter((e) => e.gone);
  const boss = cs.enemies.find((e) => def(e).isBoss);
  if (cs.over === 'fled') return { end: 'fled', enemyId: (boss ?? cs.enemies.find((e) => !e.dead) ?? cs.enemies[0])?.enemyId ?? '', others: 0 };
  const e = boss ?? last(felled) ?? last(gone) ?? cs.enemies[0];
  if (!e) return { end: 'felled', enemyId: '', others: 0 };
  if (!e.gone) return { end: 'felled', enemyId: e.enemyId, others: Math.max(0, felled.length - 1) };
  const human = !!def(e).human;
  return { end: human ? 'human' : 'left', enemyId: e.enemyId, others: gone.filter((x) => x !== e && !!def(x).human === human).length };
}

function endCombat(ctx: Ctx, cs: CombatState, result: 'win' | 'fled' | 'lose'): void {
  const { s, c, rng } = ctx;
  cs.over = result;
  const xpBefore = s.player.xp;
  const levelBefore = s.player.level;
  const loot: string[] = [];
  const notes: string[] = [];
  s.stats.battles++;
  const summary: string[] = [];
  const outer: string[] = ctx.changes;
  ctx.changes = summary;
  if (result === 'win') {
    summary.push('切り抜けた。');
    // 経験値は勝ったときだけ。倒した敵ごとに入る（GDD v0.7 5.4）。人間は話して退かせても・逃げられても同じだけ入る
    const beaten = cs.enemies.filter((e) => e.dead && !e.gone);
    const talked = cs.enemies.filter((e) => e.gone && !!byId(c.enemies, e.enemyId).human);
    gainXp(ctx, [...beaten, ...talked].reduce((n, e) => n + byId(c.enemies, e.enemyId).xp, 0));
    if (cs.raid) {
      const who = (s.event ? byId(c.events, s.event.eventId).raid?.who : undefined) ?? 'echo';
      const won = c.raid.text.win[who].replaceAll('{me}', meOf(s, c));
      summary.push(won);
      notes.push(won);
      changeDespair(ctx, -2);
    }
    const picked = summary.length;
    for (const e of beaten) {
      for (const d of byId(c.enemies, e.enemyId).drop) if (rng.next() < d.chance) addMaterial(ctx, d.materialId, d.qty);
      // 呼ぶ者（去った仲間）を倒すと、遺品が手に入る
      onCallerDefeated(ctx, e.enemyId, (id) => addItem(ctx, id, 1));
    }
    loot.push(...summary.slice(picked));
  } else if (result === 'fled') {
    summary.push('逃げ切った。');
    s.stats.fled++;
    changeDespair(ctx, BALANCE.fleeDespair);
  }
  const left = Math.floor(cs.noise / 2);
  const noted = summary.length;
  if (left > 0 && result !== 'lose') addAreaNoise(ctx, left);
  for (const cond of s.player.conditions.slice()) {
    if (byId(c.conditions, cond.id).cure.afterCombat) {
      s.player.conditions = s.player.conditions.filter((x) => x.id !== cond.id);
      summary.push(`「${byId(c.conditions, cond.id).name}」がおさまった`);
    }
  }
  notes.push(...summary.slice(noted));
  cs.summary = summary;
  ctx.changes = outer;
  if (result !== 'lose') {
    // 古いセーブの途中の戦闘には始まりのようすがないので、いまの値で代わりにする（増減なしと出る）
    const now = snapshot(s);
    const was = cs.before ?? now;
    cs.result = {
      ...combatEnding(c, cs),
      turns: cs.round,
      hp: [was.hp, now.hp],
      mind: [was.mind, now.mind],
      despair: [was.despair, now.despair],
      infection: [was.infection, now.infection],
      conditions: now.conditions.filter((id) => !was.conditions.includes(id)),
      xp: s.player.xp - xpBefore,
      levels: s.player.level - levelBefore,
      loot,
      broken: [now.weapon ? null : was.weapon, now.armor ? null : was.armor].filter((x) => x !== null),
      bitten: s.companions.filter((x) => x.status === 'bitten' && was.mates.includes(x.id)).map((x) => x.id),
      notes,
    };
  }
  checkDefeat(ctx);
}

/** 予約した行動をまとめて実行し、1ラウンドを進める */
export function executeRound(ctx: Ctx, actions: CombatAction[]): void {
  const { s, c } = ctx;
  const cs = s.combat;
  if (!cs || cs.over) throw new Error('戦闘中ではない');
  // 予約の検証（全体を順に確かめる）
  const queue: CombatAction[] = [];
  for (const a of actions) {
    const check = canReserve(s, c, queue, a);
    if (!check.ok) throw new Error(`予約できない行動：${a.action}（${check.reason ?? ''}）`);
    queue.push(a);
  }
  cs.offBalance = false;
  cs.guard = false;
  const log: string[] = [];
  const outer = ctx.changes;
  ctx.changes = [];

  for (const a of queue) {
    playerAction(ctx, cs, a, log);
    if (cs.over === 'fled' || s.player.hp <= 0 || s.player.mind <= 0) break;
    if (alive(cs).length === 0) break;
  }

  if (!cs.over && alive(cs).length > 0 && s.player.hp > 0 && s.player.mind > 0) {
    const order = alive(cs).sort((a, b) => byId(c.enemies, b.enemyId).speed - byId(c.enemies, a.enemyId).speed || a.uid - b.uid);
    for (const e of order) {
      if (e.dead) continue;
      enemyAct(ctx, cs, e, log);
      screamAct(ctx, cs, e, log);
      auraAct(ctx, e, log);
      mendAct(ctx, cs, e, log);
      if (e.stun > 0) e.stun--;
      if (s.player.hp <= 0 || s.player.mind <= 0) break;
    }
    // 騒音による増援（GDD 7.4）
    if (cs.reinforcements < (cs.bossFight || cs.raid ? MAX_REINFORCEMENTS_BOSS : MAX_REINFORCEMENTS) && s.player.hp > 0) {
      const sure = cs.noise >= 8;
      const maybe = cs.noise >= 5 && ctx.rng.next() < 0.5;
      if (sure || maybe) {
        const loc = byId(c.locations, s.locationId);
        const pool = loc.encounterPool.length ? loc.encounterPool : [{ enemyId: 'EN01', weight: 1 }];
        const id = ctx.rng.weighted(pool.map((p) => ({ value: p.enemyId, weight: p.weight }))) ?? 'EN01';
        spawnEnemy(ctx, cs, id);
        cs.reinforcements++;
        s.flags['lastCombatReinforced'] = true;
        log.push(asFoe(tell(ctx, 'reinforce', c.combatText.reinforce, { enemy: enemyName(ctx, cs.enemies[cs.enemies.length - 1] as EnemyState) })));
        changeDespair(ctx, 1);
      }
    }
  }

  const sideEffects = ctx.changes.filter((t) => !t.startsWith('体力') && !t.startsWith('精神力'));
  // 「絶望値+1」のような数字だけの知らせは、語りと分けて（ ）に入れる
  log.push(...sideEffects.map((x) => (/^[^。「（]*[+−]\d+$/.test(x) ? `（${x}）` : x)));
  ctx.changes = outer;

  // 結果
  cs.history = [...(cs.history ?? []), { round: cs.round - 1, lines: cs.roundLog }].slice(-MAX_TURN_LOG);
  cs.roundLog = log;
  if (s.player.hp <= 0 || s.player.mind <= 0 || s.despair >= 100) {
    endCombat(ctx, cs, 'lose');
    return;
  }
  if (cs.over === 'fled') {
    endCombat(ctx, cs, 'fled');
    return;
  }
  if (alive(cs).length === 0) {
    endCombat(ctx, cs, 'win');
    return;
  }
  for (const e of alive(cs)) setIntent(ctx, e);
  tellSigns(ctx, cs, log);
  cs.round++;
}

/** 囮・治療品の数（UI表示用） */
export function itemCountByCategory(s: RunState, c: Content, category: ItemDef['category']): number {
  return s.inventory.filter((e) => byId(c.items, e.itemId).category === category).reduce((n, e) => n + e.qty, 0);
}

