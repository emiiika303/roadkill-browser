/**
 * エコーズの台詞を、戦闘の状況から選ぶ（純粋な関数）。
 * ゲームの乱数は使わない：台詞を選んでも、命中や行動の結果は変わらない。
 */
import { byId } from './content';
import { echoText } from './rules';
import type { Content, EchoSpeech, EnemyDef, EnemyState, RunState } from './types';

export type SpeechKind = keyof EchoSpeech;

/** 今の状況に合う台詞の種類（戦闘画面の敵の欄） */
export function speechKind(e: EnemyState, def: EnemyDef, round: number): SpeechKind {
  // 残響に正しく応えられて止まっているあいだだけ、人の言葉（ひらがな）に戻る
  if (e.calm && e.stun > 0) return 'right';
  if (e.rage > 0) return 'rage';
  // 傷ついて襲いかかるときも、言葉が壊れる
  if ((e.intent === 'bite' || e.intent === 'grab') && e.hp <= def.hp / 2) return 'rage';
  return round <= 1 ? 'meet' : 'murmur';
}

/** 同じ種類の台詞は、ラウンドごとに順ぐりに変わる（続けて同じものを選ばない）。始まりの位置は、ランと個体ごとに違う */
function pickLine(lines: readonly string[], seed: number, uid: number, round: number): string {
  const start = (Math.imul(seed ^ (uid * 0x9e3779b1), 0x85ebca6b) >>> 8) % Math.max(1, lines.length);
  return lines[(start + round) % Math.max(1, lines.length)] ?? '……';
}

/** 種類を決めて台詞を1つ選ぶ。その種類がないときは、応えそこね→激昂、ほかは出さない（空文字） */
export function speechLine(s: RunState, c: Content, e: EnemyState, kind: SpeechKind): string {
  const sp = byId(c.enemies, e.enemyId).echo?.speech;
  if (!sp) return '';
  const lines = sp[kind] ?? (kind === 'wrong' ? sp.rage : []);
  return lines.length ? echoText(s, c, pickLine(lines, s.seed, e.uid, s.combat?.round ?? 1)) : '';
}

/** 戦闘画面の敵の欄に出す台詞 */
export function currentSpeech(s: RunState, c: Content, e: EnemyState): { kind: SpeechKind; text: string } {
  const kind = speechKind(e, byId(c.enemies, e.enemyId), s.combat?.round ?? 1);
  // 影の場面で声を聞いていたら、最初のターンは同じ声を出す
  if (kind === 'meet' && s.combat?.voice) return { kind, text: s.combat.voice };
  return { kind, text: speechLine(s, c, e, kind) };
}

/** 敵の番につぶやく台詞。index は敵の番の抽選で決まった番号。敵の欄に出ている台詞とは変える */
export function mutterLine(s: RunState, c: Content, e: EnemyState, index: number): string {
  const lines = byId(c.enemies, e.enemyId).echo?.speech.murmur ?? [];
  const at = lines[index % Math.max(1, lines.length)] ?? '……';
  const line = echoText(s, c, at);
  if (lines.length < 2 || line !== currentSpeech(s, c, e).text) return line;
  return echoText(s, c, lines[(index + 1) % lines.length] ?? at);
}
