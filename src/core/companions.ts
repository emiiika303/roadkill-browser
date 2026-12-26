/**
 * 仲間NPC（GDD 12章）と感染度（GDD 6.3）。
 * 仲間は戦闘で個別に操作しない。同行しているあいだのバフと、信頼で働く専用コマンドで手助けする。
 * どちらも Ctx（処理中の状態のコピー＋乱数）を書き換える純粋な処理。DOMには触れない。
 */
import { byId } from './content';
import { meOf } from './narrate';
import { checkMod, type Ctx, decode, evalCondition, hasTrait, infectionStage, learnRecipe, rollCheck, traitsOf, traitSum } from './rules';
import type { CompanionBuff, CompanionDef, CompanionSkill, CompanionState, Content, RunState, TalkLine } from './types';

/** 「仲間と話す」：1依頼に1回、信頼+5・恐怖−5 */
export const TALK_TRUST = 5;
export const TALK_FEAR = -5;
/** 恐怖がこの値以上で、去る前の気配が出る。次の依頼の終わりにまだ高ければ去る */
export const FEAR_WARN = 70;
/** 恐怖がこの値未満に下がれば、気配はおさまる */
export const FEAR_CALM = 50;
/** 噛まれた仲間が去るまでの時間（分） */
export const BITTEN_LEAVE_MINUTES = 180;
/** 去った仲間が「呼ぶ者」として現れる確率（遭遇ごと） */
export const CALLER_CHANCE = 0.25;
/** 戦闘で「〇〇に頼む」（P4）：頼むたびに恐怖+5、成功で信頼+3。成功率は信頼+30%（最大90%）。恐怖70以上だと頼めない */
export const ASK_FEAR = 5;
export const ASK_TRUST = 3;
export const ASK_BASE_PERCENT = 30;
export const ASK_MAX_PERCENT = 90;
export const ASK_REFUSE_FEAR = 70;
/** 記者［聞き込み］：仲間に誘う判定への補正 */
export const RECRUIT_CHA_BONUS = 2;

// ---------------------------------------------------------------- 参照

export function companionDef(c: Content, id: string): CompanionDef {
  return byId(c.companions, id);
}

/** 同行している仲間（噛まれて、まだ去っていない仲間を含む） */
export function presentCompanions(s: RunState): CompanionState[] {
  return s.companions.filter((x) => x.status === 'with' || x.status === 'bitten');
}

export function seats(s: RunState, c: Content): number {
  return byId(c.vehicles, s.vehicleId).seats;
}

export function seatFree(s: RunState, c: Content): boolean {
  return presentCompanions(s).length < seats(s, c);
}

/** 同行している仲間のバフ（種類ごと） */
export function companionBuffs<K extends CompanionBuff['type']>(s: RunState, c: Content, type: K): Extract<CompanionBuff, { type: K }>[] {
  return presentCompanions(s)
    .map((x) => companionDef(c, x.id).buff)
    .filter((b): b is Extract<CompanionBuff, { type: K }> => b.type === type);
}

/** 信頼が足りていて、いま働く専用コマンド（仲間の状態と定義の組） */
export function activeSkill<K extends CompanionSkill['type']>(
  s: RunState,
  c: Content,
  type: K,
): { st: CompanionState; def: CompanionDef; skill: Extract<CompanionSkill, { type: K }> } | null {
  for (const st of presentCompanions(s)) {
    const def = companionDef(c, st.id);
    if (def.skill.type === type && st.trust >= def.skillTrust) return { st, def, skill: def.skill as Extract<CompanionSkill, { type: K }> };
  }
  return null;
}

/** 治療の効果の上乗せ（%）：特性＋仲間。合わせて100%まで */
export function healBonusPercent(s: RunState, c: Content): number {
  const trait = traitsOf(s, c, 'healBonus').reduce((n, x) => n + x.percent, 0);
  const comp = companionBuffs(s, c, 'healBonus').reduce((n, b) => n + b.percent, 0);
  return Math.min(100, trait + comp);
}

/** 料理の回復の倍率（千鶴がいると2倍。しばらく効く料理は、時間が長くなる） */
export function dishMultiplier(s: RunState, c: Content): number {
  return companionBuffs(s, c, 'foodDouble').length > 0 ? 2 : 1;
}

// ---------------------------------------------------------------- 信頼と恐怖

const clamp = (n: number): number => Math.max(0, Math.min(100, n));

export function changeTrust(ctx: Ctx, st: CompanionState, delta: number, report = true): void {
  const before = st.trust;
  st.trust = clamp(st.trust + delta);
  const real = st.trust - before;
  if (real !== 0 && report) ctx.changes.push(`${companionDef(ctx.c, st.id).name}の信頼 ${real > 0 ? '+' : '−'}${Math.abs(real)}`);
}

/** 恐怖を変える。美穂［母の強さ］は上昇が半分 */
export function changeFear(ctx: Ctx, st: CompanionState, delta: number, report = true): void {
  let d = delta;
  if (d > 0 && hasTrait(ctx.s, ctx.c, 'fearHalf')) d = Math.floor(d / 2);
  const before = st.fear;
  st.fear = clamp(st.fear + d);
  const real = st.fear - before;
  if (real !== 0 && report) ctx.changes.push(`${companionDef(ctx.c, st.id).name}の恐怖 ${real > 0 ? '+' : '−'}${Math.abs(real)}`);
}

export function trustAll(ctx: Ctx, delta: number): void {
  for (const st of presentCompanions(ctx.s)) changeTrust(ctx, st, delta);
}

export function fearAll(ctx: Ctx, delta: number): void {
  for (const st of presentCompanions(ctx.s)) changeFear(ctx, st, delta);
}

// ---------------------------------------------------------------- 加入・負傷・別れ

export function recruit(ctx: Ctx, id: string): void {
  const { s, c } = ctx;
  if (s.companions.some((x) => x.id === id)) return;
  const def = companionDef(c, id);
  if (!seatFree(s, c)) {
    ctx.changes.push(`同行の空きがない（${def.name}は加わらなかった）`);
    return;
  }
  s.companions.push({
    id,
    status: 'with',
    trust: def.startTrust,
    fear: def.startFear,
    warned: false,
    talked: false,
    spoken: [],
    shortCount: 0,
    bittenAt: null,
    uses: 0,
    callerDone: false,
  });
  ctx.changes.push(`仲間：${def.fullName}が加わった`);
  s.log.push(`${def.name}が仲間になった`);
  if (def.teachRecipe) learnRecipe(ctx, def.teachRecipe);
}

/** 頼んだときの成功率（%）：信頼+30、最大90 */
export function askPercent(st: CompanionState): number {
  return Math.min(ASK_MAX_PERCENT, st.trust + ASK_BASE_PERCENT);
}

/** 同行している仲間（id があればその仲間、なければだれか1人）が噛まれる。数時間後に去る */
export function biteCompanion(ctx: Ctx, id?: string): void {
  const { s, c, rng } = ctx;
  const list = s.companions.filter((x) => x.status === 'with' && (id === undefined || x.id === id));
  if (list.length === 0) return;
  const st = id === undefined ? list[rng.int(0, list.length - 1)] : list[0];
  if (!st) return;
  st.status = 'bitten';
  st.bittenAt = s.clock;
  const name = companionDef(c, st.id).name;
  ctx.changes.push(`${name}が、噛まれた。`);
  s.log.push(`${name}が、噛まれた。`);
}

/** 仲間が去る（恐怖）。知らせを出す */
function leave(ctx: Ctx, st: CompanionState, kind: 'left' | 'lost'): void {
  const { s, c } = ctx;
  const def = companionDef(c, st.id);
  st.status = kind;
  if (kind === 'lost') {
    // 去った仲間は「呼ぶ者」として現れることがある。名前は分かっているので、応え方も分かる
    decode({ ...ctx, changes: [] }, def.callerEnemyId);
  }
  s.notices.push({ title: kind === 'lost' ? `${def.name}との別れ` : `${def.name}が去った`, text: kind === 'lost' ? `${def.bittenFarewell}\n\n${c.raid.text.lost.replaceAll('{mate}', def.name)}` : def.farewell, changes: [] });
  s.log.push(`${def.name}が去った`);
}

/** 依頼を終えたとき：結末で信頼・恐怖が動き、気配の出ていた仲間は去る。話した印を戻す */
export function onQuestComplete(ctx: Ctx, route: 'A' | 'B' | 'C' | undefined): void {
  for (const st of presentCompanions(ctx.s)) {
    if (route === 'A') {
      changeTrust(ctx, st, 10);
      changeFear(ctx, st, -5);
    } else if (route === 'B') changeTrust(ctx, st, 5);
    else if (route === 'C') {
      changeTrust(ctx, st, -5);
      changeFear(ctx, st, 5);
    }
    st.talked = false;
    st.usedThisQuest = false;
  }
}

/** 街の崩壊のあと：仲間が怖がる。気配の出ていた仲間は、まだ怖ければ去る */
export function onWorldChange(ctx: Ctx): void {
  for (const st of presentCompanions(ctx.s)) changeFear(ctx, st, 8);
  for (const st of ctx.s.companions.filter((x) => x.status === 'with')) {
    if (st.warned && st.fear >= FEAR_WARN) leave(ctx, st, 'left');
  }
}

/**
 * 毎ステップの終わりの処理（時間がたったあと）：
 * 噛まれた仲間が去る、末期の感染で信頼が下がる、拠点で恐怖の高い仲間が「去る前の気配」を見せる。
 */
export function companionTick(ctx: Ctx, before: number): void {
  const { s, c } = ctx;
  for (const st of s.companions) {
    if (st.status === 'bitten' && st.bittenAt !== null && s.clock - st.bittenAt >= BITTEN_LEAVE_MINUTES) leave(ctx, st, 'lost');
  }
  const hours = Math.floor(s.clock / 60) - Math.floor(before / 60);
  if (hours > 0 && (s.player.infection ?? 0) >= 80) for (const st of presentCompanions(s)) changeTrust(ctx, st, -2 * hours, false);
  for (const st of s.companions.filter((x) => x.status === 'with')) {
    if (st.warned && st.fear < FEAR_CALM) st.warned = false;
    if (s.phase === 'hub' && !st.warned && st.fear >= FEAR_WARN) {
      st.warned = true;
      const def = companionDef(c, st.id);
      s.notices.push({ title: `${def.name}の様子`, text: `${def.warning}\n\n（恐怖が高い。話したり、料理をしたりして落ち着かせないと、次の部品を手に入れるころに去ってしまう）`, changes: [] });
    }
  }
}

// ---------------------------------------------------------------- 会話（GDD 12.3）

function lineOk(s: RunState, c: Content, st: CompanionState, l: TalkLine): boolean {
  if (st.spoken.includes(l.id)) return false;
  if (l.minTrust !== undefined && st.trust < l.minTrust) return false;
  if (l.maxTrust !== undefined && st.trust > l.maxTrust) return false;
  return (l.when ?? []).every((cond) => evalCondition(s, c, cond));
}

/** 次に話す台詞（状況に合うもののうち、優先度の高い順。同じ台詞は繰り返さない） */
export function nextTalkLine(s: RunState, c: Content, st: CompanionState): TalkLine | null {
  const def = companionDef(c, st.id);
  const ok = def.talk.filter((l) => lineOk(s, c, st, l)).sort((a, b) => b.priority - a.priority);
  return ok[0] ?? null;
}

/** 仲間と話す。時間はかからない。1依頼に1回だけ信頼が上がり、2回目からは短い一言 */
export function talk(ctx: Ctx, id: string): string {
  const { s, c } = ctx;
  const st = presentCompanions(s).find((x) => x.id === id);
  if (!st) throw new Error('その仲間はいない');
  const def = companionDef(c, id);
  if (st.talked) {
    const line = def.short[st.shortCount % Math.max(1, def.short.length)] ?? '……';
    st.shortCount++;
    return `［${def.name}］\n${line}`;
  }
  st.talked = true;
  const line = nextTalkLine(s, c, st);
  if (line) st.spoken.push(line.id);
  const extra = traitsOf(s, c, 'talkBonus');
  changeTrust(ctx, st, TALK_TRUST + (hasTrait(s, c, 'trustBonus')?.value ?? 0) + extra.reduce((n, x) => n + x.trust, 0));
  changeFear(ctx, st, TALK_FEAR - extra.reduce((n, x) => n + x.fear, 0));
  const text = line?.text ?? def.short[st.shortCount % Math.max(1, def.short.length)] ?? '……';
  return `［${def.name}］\n${text}`;
}

// ---------------------------------------------------------------- 呼ぶ者（GDD 12.4）

/** 遭遇のとき、去った仲間が「呼ぶ者」として現れるか（現れるなら、その敵のid） */
export function rollCaller(ctx: Ctx): string | null {
  const { s, c, rng } = ctx;
  const lost = s.companions.filter((x) => x.status === 'lost' && !x.callerDone);
  if (lost.length === 0) return null;
  if (rng.next() >= CALLER_CHANCE) return null;
  const st = lost[rng.int(0, lost.length - 1)];
  return st ? companionDef(c, st.id).callerEnemyId : null;
}

/** 呼ぶ者を倒した：遺品が手に入り、もう現れない */
export function onCallerDefeated(ctx: Ctx, enemyId: string, addItemFn: (id: string) => void): void {
  const { s, c } = ctx;
  for (const st of s.companions) {
    const def = companionDef(c, st.id);
    if (def.callerEnemyId !== enemyId || st.callerDone) continue;
    st.callerDone = true;
    addItemFn(def.keepsakeItemId);
    s.log.push(`${def.name}の遺品を手に入れた`);
  }
}

// ---------------------------------------------------------------- 感染度（GDD 6.3）

export const INFECTION_START = 30;
export const INFECTION_PER_HOUR = 5;
/** 戦闘で噛みつきを受けたときに感染する確率。防具があると半分（自動周回で決めた値、試遊で調整） */
export const BITE_INFECT_CHANCE = 0.04;
/** 抑制薬・七海の処置の判定 */
export const BITE_CARE_TARGET = 11;

/**
 * 感染判定。感染が決まりそうなとき、小百合の処置（1回）、七海の判定（1回）で防げる。
 * log を渡すと、文を戦闘の記録に書く（なければ変化の一覧に書く）。
 */
export function infectionCheck(ctx: Ctx, chance: number, log?: string[]): void {
  const { s, c, rng } = ctx;
  if (s.player.infection !== null) return;
  if (rng.next() >= chance) return;
  const say = (t: string): void => {
    if (log) log.push(t);
    else ctx.changes.push(t);
  };
  const me = meOf(s, c);
  const care = activeSkill(s, c, 'biteCare');
  if (care && care.st.uses === 0) {
    care.st.uses++;
    say(`${care.def.name}がすぐに、${me}の傷口を処置した。`);
    say('（感染を防いだ・咬傷の処置は1回まで）');
    return;
  }
  if (hasTrait(s, c, 'biteCare') && !s.player.biteCareUsed) {
    s.player.biteCareUsed = true;
    const r = rollCheck(ctx, checkMod(s, c, 'INT'), BITE_CARE_TARGET);
    if (r.result === 'success') {
      say(`${me}はとっさに傷口を洗い、きつく縛った。`);
      say('（知力の判定：成功・感染を防いだ）');
      return;
    }
    say(`${me}は傷口を洗ったが、間に合わなかった。`);
    say('（知力の判定：失敗）');
  }
  s.player.infection = INFECTION_START;
  s.player.infectionBank = 0;
  say(`${me}は、感染した。`);
  say(`（感染度${INFECTION_START}）`);
  s.notices.push({ title: '感染', text: c.text.infection.infected, changes: [] });
  s.log.push('感染した');
}

/** 時間の経過で感染が進む（抑制薬の効いているあいだは止まる）。段階が進んだら知らせる */
export function infectionTick(ctx: Ctx, before: number): void {
  const { s, c } = ctx;
  const p = s.player;
  if (p.infection === null || s.clock <= before) return;
  const from = Math.max(before, p.suppressedUntil);
  const active = Math.max(0, s.clock - from);
  p.infectionBank += active;
  const stageBefore = infectionStage(s);
  while (p.infectionBank >= 60 && p.infection < 100) {
    p.infectionBank -= 60;
    p.infection = Math.min(100, p.infection + Math.max(1, INFECTION_PER_HOUR - traitSum(s, c, 'infectionSlow')));
  }
  const stageAfter = infectionStage(s);
  if (stageAfter !== stageBefore && p.infection < 100) {
    if (stageAfter === 'fever') s.notices.push({ title: '発熱', text: c.text.infection.fever, changes: [] });
    if (stageAfter === 'late') s.notices.push({ title: '末期', text: c.text.infection.late, changes: [] });
  }
}
