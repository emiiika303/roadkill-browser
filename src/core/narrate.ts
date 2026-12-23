/**
 * 戦闘の語り（TRPGのGMのように、目の前で起きたことを語る）。純粋な関数。
 * 文章は data/text/combat.json（こちらの行動）と、敵ごとの narration（相手の様子）にある。
 * ゲームの乱数は使わない：どの文が出ても、命中や行動の結果は変わらない。
 */
import { byId } from './content';
import type { CombatState, Content, EnemyDef, EnemyState, RunState } from './types';

/** 何度も出る文は、順ぐりに変える（続けて同じ文を出さない）。始まりの位置は、ランごとに違う */
export function pickSaid(s: RunState, key: string, lines: readonly string[]): string {
  const cs = s.combat;
  if (!lines.length) return '';
  let h = s.seed | 0;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 0x01000193);
  const n = cs?.said?.[key] ?? 0;
  if (cs) cs.said = { ...(cs.said ?? {}), [key]: n + 1 };
  return lines[((h >>> 8) + n) % lines.length] ?? '';
}

const defOf = (c: Content, e: EnemyState): EnemyDef => byId(c.enemies, e.enemyId);

/** 語りでの呼び方（「男」など）。ちがう種類の敵がいっしょにいるときは、誰のことか分かるように名前で呼ぶ */
export function whoOf(c: Content, cs: CombatState, e: EnemyState): string {
  const def = defOf(c, e);
  const mixed = cs.enemies.some((x) => !x.dead && x.enemyId !== e.enemyId);
  return mixed ? def.name : (def.narration?.who ?? def.name);
}

export type NarrateVars = Partial<Record<'who' | 'weapon' | 'item' | 'enemy', string>>;

/** 文を1つ選んで、{who} などを入れる */
export function tell(s: RunState, key: string, lines: readonly string[] | undefined, vars: NarrateVars = {}): string {
  return pickSaid(s, key, lines ?? []).replace(/\{(who|weapon|item|enemy)\}/g, (_, k: keyof NarrateVars) => vars[k] ?? '');
}

/** 相手の弱り具合 */
export function band(e: EnemyState, def: EnemyDef): 'fresh' | 'hurt' | 'weak' {
  const r = e.hp / def.hp;
  return r <= 0.35 ? 'weak' : r <= 0.7 ? 'hurt' : 'fresh';
}

/** 攻撃の文。武器の種類で変わる（素手は fist） */
export function attackLine(s: RunState, c: Content, who: string, kind: 'hit' | 'strong' | 'miss'): string {
  const t = c.combatText;
  const id = s.equipment.weapon?.itemId;
  const style = (id && t.styles[id]) || 'fist';
  const weapon = id ? byId(c.items, id).name : '拳';
  if (kind !== 'miss') return tell(s, `${kind}.${style}`, t[kind][style], { who, weapon });
  const m = style === 'fist' || style === 'spear' ? style : 'swing';
  return tell(s, `miss.${m}`, t.miss[m], { who, weapon });
}

/** 次の動きの語り（予兆）。画面の「→ 噛みつき」と必ず同じ動きを語る */
export function signLine(s: RunState, c: Content, cs: CombatState, e: EnemyState): string {
  const n = defOf(c, e).narration;
  if (!n || e.dead || e.intent === 'left' || e.intent === 'stunned') return '';
  const line = tell(s, `${e.enemyId}.sign.${e.intent}`, n.sign[e.intent]);
  return line.replaceAll(n.who, whoOf(c, cs, e));
}
