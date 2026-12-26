/**
 * 戦闘の語り（TRPGのGMのように、目の前で起きたことを語る）。純粋な関数。
 * どの文にも「誰が」を入れる（{me} 自分、{who} 相手）。
 * 文章は data/text/combat.json（こちらの行動）と、敵ごとの narration（相手の様子）にある。
 * ゲームの乱数は使わない：どの文が出ても、命中や行動の結果は変わらない。
 */
import { byId } from './content';
import type { CombatState, Content, EnemyDef, EnemyState, RunState } from './types';

/** 語りに要るものだけ（Ctx をそのまま渡せる） */
interface Teller {
  s: RunState;
  c: Content;
}

// ---------------------------------------------------------------- 誰の行か（色分け）

export type Side = 'me' | 'foe' | 'hot';
const MARK: Record<Exclude<Side, 'me'>, string> = { foe: '\u0001', hot: '\u0002' };

/** 相手の行に印をつける（画面で色を分ける。激昂した相手は hot）。印のない行は自分の側 */
export function asFoe(line: string, e?: EnemyState): string {
  return line ? (e && e.rage > 0 ? MARK.hot : MARK.foe) + line : line;
}

/** ログの1つを、画面の行に分ける。改行のあとも、同じ側の行になる */
export function splitLog(entry: string): { side: Side; text: string }[] {
  const side: Side = entry.startsWith(MARK.hot) ? 'hot' : entry.startsWith(MARK.foe) ? 'foe' : 'me';
  return (side === 'me' ? entry : entry.slice(1))
    .split('\n')
    .filter((x) => x)
    .map((text) => ({ side, text }));
}

// ---------------------------------------------------------------- 呼び方

const defOf = (c: Content, e: EnemyState): EnemyDef => byId(c.enemies, e.enemyId);

/** 大きく出す名前：二つ名。なければ、ふつうの名前 */
export const titleOf = (def: EnemyDef): string => def.epithet ?? def.name;

/** 操作キャラの下の名前 */
export function meOf(s: RunState, c: Content): string {
  const name = byId(c.characters, s.player.characterId).name;
  return name.split(' ')[1] ?? name;
}

/** 同じ呼び方の敵が2体以上いるときの「A」「B」…（出てきた順） */
export function letterOf(c: Content, cs: CombatState, e: EnemyState): string {
  const same = cs.enemies.filter((x) => defOf(c, x).narration.who === defOf(c, e).narration.who);
  return same.length > 1 ? String.fromCharCode(65 + same.findIndex((x) => x.uid === e.uid)) : '';
}

/** 語りでの相手の呼び方（長い名前は短くする。「帰宅者A」） */
export function whoOf(c: Content, cs: CombatState, e: EnemyState): string {
  return defOf(c, e).narration.who + letterOf(c, cs, e);
}

// ---------------------------------------------------------------- 文を選ぶ

export type NarrateVars = Partial<Record<'who' | 'weapon' | 'item' | 'enemy', string>>;

/** 文の始まり方（「{me}は」「{me}の」など） */
const headOf = (line: string): string => /^\{\w+\}./.exec(line)?.[0] ?? '';

/**
 * 文を1つ選んで、名前を入れる。同じ文は続けて出さず、
 * 直前の文と始まり方（「葵は」）が同じ文も、ほかにあれば避ける。始まりの位置は、ランごとに違う
 */
export function tell({ s, c }: Teller, key: string, lines: readonly string[] | undefined, vars: NarrateVars = {}): string {
  if (!lines?.length) return '';
  const cs = s.combat;
  const last = cs?.said?.[key];
  let start: number;
  if (last === undefined) {
    let h = s.seed | 0;
    for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 0x01000193);
    start = (h >>> 8) % lines.length;
  } else start = last + 1;
  const order = lines.map((_, i) => (start + i) % lines.length).filter((i) => lines.length === 1 || i !== last);
  const at = order.find((i) => headOf(lines[i] ?? '') !== cs?.saidHead) ?? order[0] ?? 0;
  const line = lines[at] ?? '';
  if (cs) {
    cs.said = { ...(cs.said ?? {}), [key]: at };
    cs.saidHead = headOf(line.slice(line.lastIndexOf('\n') + 1));
  }
  const all: Record<string, string | undefined> = { me: meOf(s, c), ...vars };
  return line.replace(/\{(\w+)\}/g, (_, k: string) => all[k] ?? '');
}

/** 相手の弱り具合 */
export function band(e: EnemyState, def: EnemyDef): 'fresh' | 'hurt' | 'weak' {
  const r = e.hp / def.hp;
  return r <= 0.35 ? 'weak' : r <= 0.7 ? 'hurt' : 'fresh';
}

/** 攻撃の文。武器の種類で変わる（素手は fist） */
export function attackLine(t: Teller, who: string, kind: 'hit' | 'strong' | 'miss'): string {
  const text = t.c.combatText;
  const id = t.s.equipment.weapon?.itemId;
  const style = (id && text.styles[id]) || 'fist';
  const weapon = id ? byId(t.c.items, id).name : '拳';
  if (kind !== 'miss') return tell(t, `${kind}.${style}`, text[kind][style], { who, weapon });
  const m = style === 'fist' || style === 'spear' ? style : 'swing';
  return tell(t, `miss.${m}`, text.miss[m], { who, weapon });
}

/** 次の動きの語り（予兆）。画面の「→ 噛みつき」と必ず同じ動きを語る */
export function signLine(t: Teller, cs: CombatState, e: EnemyState): string {
  const n = defOf(t.c, e).narration;
  if (e.dead || e.intent === 'left' || e.intent === 'stunned') return '';
  if (e.heavy) {
    if (n.heavySign) return tell(t, `${e.enemyId}.heavySign`, n.heavySign, { who: whoOf(t.c, cs, e) });
    const kind = defOf(t.c, e).human ? 'human' : 'echo';
    return tell(t, `heavySign.${kind}`, t.c.combatText.heavySign[kind], { who: whoOf(t.c, cs, e) });
  }
  return tell(t, `${e.enemyId}.sign.${e.intent}`, n.sign[e.intent], { who: whoOf(t.c, cs, e) });
}
