/**
 * 戦闘ログと結果の表の組み立て（純粋な関数。画面には触らない）。
 * 文字の色分け：受けたダメージだけ差し色、与えたダメージは太字、ほかはふつうの字。
 */
import { titleOf } from '../core/narrate';
import { byId } from '../core/content';
import { companionDef } from '../core/companions';
import type { CombatResult, Content } from '../core/types';

export interface LogPart {
  text: string;
  /** hurt：受けたダメージ、dealt：与えたダメージ */
  tone: '' | 'hurt' | 'dealt';
}

/** 数字の知らせ（（ ）だけの行）。語りの下に小さく出す */
export const isNote = (line: string): boolean => /^（[^（）]*）$/.test(line);

/** ログの1行を、色分けする部分ごとに分ける。つなげると元の文に戻る */
export function logParts(line: string): LogPart[] {
  const out: LogPart[] = [];
  let at = 0;
  for (const m of line.matchAll(/(\d+ダメージ)|((?:体力|精神力)−\d+)/g)) {
    if (m.index > at) out.push({ text: line.slice(at, m.index), tone: '' });
    out.push({ text: m[0], tone: m[1] ? 'dealt' : 'hurt' });
    at = m.index + m[0].length;
  }
  if (at < line.length) out.push({ text: line.slice(at), tone: '' });
  return out;
}

/**
 * 敵の欄の台詞を、差し色にする部分とふつうの部分に分ける。つなげると元の文に戻る。
 * 激昂しているときだけ、最後の叫び（！！で終わる部分。叫びがなければ全部）を差し色にする
 */
export function voiceParts(text: string, enraged: boolean): { text: string; hot: boolean }[] {
  if (!enraged) return [{ text, hot: false }];
  const at = text.endsWith('！！') ? text.lastIndexOf('！！', text.length - 3) : -1;
  if (at < 0) return [{ text, hot: true }];
  return [
    { text: text.slice(0, at + 2), hot: false },
    { text: text.slice(at + 2), hot: true },
  ];
}

/** 短い揺れを付けるのは、激昂した相手の叫び（！！）だけ */
export function voiceShakes(text: string, enraged: boolean): boolean {
  return enraged && text.includes('！！');
}

export interface ResultRow {
  label: string;
  value: string;
  /** 増減（「−7」など。変わらなければ「±0」） */
  diff?: string;
  bad?: boolean;
}

const diffText = (n: number): string => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '±0');
const change = (label: string, [from, to]: [number, number], badWhen: 'down' | 'up'): ResultRow => ({
  label,
  value: from === to ? `${to}` : `${from}→${to}`,
  diff: diffText(to - from),
  bad: badWhen === 'down' ? to < from : to > from,
});

/** いつも出す4つ：ターン・体力・精神・絶望 */
export function resultMain(r: CombatResult): ResultRow[] {
  return [{ label: 'ターン', value: String(r.turns) }, change('体力', r.hp, 'down'), change('精神', r.mind, 'down'), change('絶望', r.despair, 'up')];
}

/** 同じ物は1つにまとめる（「布 +1」「布 +1」→「布 +2」） */
export function mergeLoot(loot: string[]): string[] {
  const sum = new Map<string, number>();
  for (const line of loot) {
    const m = /^(.+) \+(\d+)$/.exec(line);
    const name = m?.[1] ?? line;
    sum.set(name, (sum.get(name) ?? 0) + Number(m?.[2] ?? 0));
  }
  return [...sum].map(([name, n]) => (n > 0 ? `${name} +${n}` : name));
}

/** 起きたときだけ出すもの */
export function resultExtra(r: CombatResult, c: Content): ResultRow[] {
  const rows: ResultRow[] = [];
  const [was, now] = r.infection;
  if (r.conditions.length) rows.push({ label: '状態異常', value: r.conditions.map((id) => byId(c.conditions, id).name).join('・'), bad: true });
  if (now !== null && now !== was) rows.push({ label: '感染', value: was === null ? `感染した（${now}%）` : `${was}%→${now}%`, bad: was === null || now > was });
  if (r.bitten.length) rows.push({ label: '噛まれた', value: r.bitten.map((id) => companionDef(c, id).name).join('・'), bad: true });
  if (r.broken.length) rows.push({ label: '壊れた', value: r.broken.map((id) => byId(c.items, id).name).join('・') });
  if (r.xp > 0) rows.push({ label: '経験値', value: `+${r.xp}${r.levels > 0 ? '（レベルアップ！）' : ''}` });
  if (r.loot.length) rows.push({ label: '拾った物', value: mergeLoot(r.loot).join('、') });
  if (r.notes.length) rows.push({ label: 'ほかに', value: r.notes.join('、') });
  return rows;
}

/** 結果の見出しと描写。倒したときは敵ごとの文、それ以外は結末ごとの文 */
export function resultText(r: CombatResult, c: Content, me: string): { title: string; text: string } {
  const def = c.enemies.find((e) => e.id === r.enemyId);
  // 見出しは二つ名、文の中は戦闘の文と同じ短い名前
  const others = r.others > 0 ? `ほか${r.others}体` : '';
  const title = (def ? titleOf(def) : '相手') + others;
  const who = (def?.narration.who ?? '相手') + others;
  if (r.end === 'felled') return { title: `${title}を倒した`, text: def?.fallText ?? '' };
  const t = c.text.combatEnd[r.end];
  const fill = (x: string, name: string): string => x.replaceAll('{name}', name).replaceAll('{me}', me);
  return { title: fill(t.title, title), text: fill(t.text, who) };
}
