/**
 * 物語の見せ方（純粋な関数）：場面のページ、クエストの後日談、状況で変わる場所の描写。
 * どれも状態を読むだけで、状態も乱数も変えない。
 */
import { companionDef, presentCompanions } from './companions';
import { echoText, evalCondition } from './rules';
import { Rng } from './rng';
import type { AreaLine, ArrivalDef, Content, EndingDef, LocationDef, PageDef, PrologueScene, QuestEndingDef, RunState } from './types';

/** 結果の画面の結末の文：共通の文 → キャラごとの文 → 仲間がいるときの一文 → 締め。companions は、同行していた仲間の名前 */
export function endingText(e: EndingDef, characterId: string, companions: string[]): string {
  const comp = companions.length ? e.companionText?.replaceAll('{name}', companions.join('と')) : undefined;
  return [e.text, e.characterText?.[characterId], comp, e.closing].filter((x) => x !== undefined).join('\n\n');
}

/** 結末で読む1画面。illust は挿絵のid（null＝いまの場所の絵のまま） */
export interface EndingPage {
  text: string;
  illust: string | null;
}

/**
 * 結末で読む文と絵を、順に並べる（GDD C71）。has は、挿絵のidの絵が用意されているか。
 * 絵は1枚ずつ足せる：ないものは null になり、いまの場所の絵のまま読める。
 * キャラごとの絵（都市陥落）があれば先に見せ、締めの文で共通の絵に切りかえる。
 */
export function endingPages(s: RunState, c: Content, has: (illust: string) => boolean): EndingPage[] {
  const e = c.endings.find((x) => x.id === s.outcome?.endingId);
  if (!e) return [];
  const mates = presentCompanions(s).map((x) => companionDef(c, x.id));
  const shared = has(e.illust) ? e.illust : null;
  const own = e.characterIllust?.[s.player.characterId];
  const before = own && has(own) ? own : shared;
  const blocks = endingText(e, s.player.characterId, mates.map((x) => x.name)).split('\n\n');
  const closing = e.closing?.split('\n\n').length ?? 0;
  const pages = blocks.map((text, i) => ({ text, illust: i >= blocks.length - closing ? shared : before }));
  // 仲間の台詞は、いっしょに脱出したときだけ
  const lines = s.outcome?.kind === 'clear' ? mates.map((x) => ({ text: x.escapeLine, illust: e.linesFirst ? null : shared })) : [];
  return e.linesFirst ? [...lines, ...pages] : [...pages, ...lines];
}

/** 導入で読む場面を、順に並べる。short なら、2回目からの短い話 */
export function prologueScenes(s: RunState, c: Content, short = false): PrologueScene[] {
  const t = c.text.prologue;
  const characterId = s.player.characterId;
  const why = t.why[characterId];
  const head = short ? [t.short] : [...t.omen, ...(t.stories[characterId] ?? t.other), ...t.night];
  // 出すページが1枚もない場面（ほかの災厄の回の話など）は飛ばす
  return [...head, ...(why ? [why] : []), t.car].filter((x) => shownPages(s, c, x.pages).length > 0);
}

/** 結末の知らせの見出し */
export const endingTitle = (e: QuestEndingDef): string => `結末（${e.route}ルート）：${e.title}`;

/**
 * 拠点の襲撃「合図」の文に、去った仲間のことを入れる：{mate} 名前、{call} 呼ぶ声、{calm} 正しく応えた時の声、{keep} 遺品。
 * ほかの場面の文は、そのまま返す
 */
export function fillMate(s: RunState, c: Content, text: string): string {
  const id = s.event?.hidden['mate'];
  if (id === undefined || !text.includes('{')) return text;
  const def = companionDef(c, id);
  const echo = c.enemies.find((e) => e.id === def.callerEnemyId)?.echo?.speech;
  const words: Record<string, string> = {
    mate: def.name,
    call: echoText(s, c, echo?.meet[0] ?? ''),
    calm: echoText(s, c, echo?.right[0] ?? ''),
    keep: c.items.find((x) => x.id === def.keepsakeItemId)?.name ?? '',
  };
  return text.replace(/\{(\w+)\}/g, (all, k: string) => words[k] ?? all);
}

/** いまの状態で出すページ（条件に合わないページは飛ばす） */
export const shownPages = (s: RunState, c: Content, pages: readonly PageDef[]): PageDef[] =>
  pages.filter((p) => (p.if ?? []).every((x) => evalCondition(s, c, x))).map((p) => (p.text.includes('{') ? { ...p, text: fillMate(s, c, p.text) } : p));

/** 選択肢といっしょに出す文（隠し状態の値ごとに変わる） */
export function nodeText(s: RunState, c: Content): string {
  const ae = s.event;
  const text = ae ? (c.events.find((e) => e.id === ae.eventId)?.nodes[ae.nodeId]?.text ?? '') : '';
  return fillMate(s, c, typeof text === 'string' ? text : (text.map[ae?.hidden[text.byHidden] ?? ''] ?? ''));
}

/** 次に出る知らせがクエストの結末で、後日談があれば返す（セーブに新しい項目を足さず、見出しから探す） */
export function epilogueOf(s: RunState, c: Content): { questId: string; title: string; pages: PageDef[] } | null {
  const n = s.notices[0];
  if (!n) return null;
  for (const q of s.quests) {
    const def = q.done ? c.quests.find((x) => x.id === q.questId) : undefined;
    const e = def?.endings.find((x) => x.id === q.endingId);
    if (def && e?.epilogue?.length && endingTitle(e) === n.title) return { questId: def.id, title: def.title, pages: shownPages(s, c, e.epilogue) };
  }
  return null;
}

export interface PageView {
  /** null＝もとの場面の絵 */
  art: string | null;
  /** このページだけの挿絵。null＝なし */
  illust: string | null;
  /** null＝もとの曲 */
  music: string | null;
  /** 血しぶきが残っているか */
  blood: boolean;
}

/**
 * at枚目を開いているときの絵・音楽・血しぶき。前のページで変えたものは、次に変えるまで続く。
 * at がページの数と同じなら、最後の本文（選択肢の出る画面）。
 * jump が false なら、驚かせるページの絵は出さない（文章だけで分かるようにしてある）。
 */
export function pageView(pages: readonly PageDef[], at: number, jump = true): PageView {
  const v: PageView = { art: null, illust: pages[at]?.illust ?? null, music: null, blood: false };
  for (const p of pages.slice(0, at + 1)) {
    if (p.art !== undefined && (jump || p.fx !== 'jump')) v.art = p.art === 'scene' ? null : p.art;
    if (p.music !== undefined) v.music = p.music === 'scene' ? null : p.music;
    if (p.fx === 'blood') v.blood = true;
  }
  return v;
}

/** 場所の描写につなげる文の数の上限（スマホで、枠の中をスクロールせずに読める量） */
export const AREA_LINES_MAX = 3;

/** 着いた時に出す場面：条件に合う、まだ読んでいない最初の1つ */
export const pickArrival = (s: RunState, c: Content, loc: LocationDef): ArrivalDef | null =>
  loc.arrivals?.find((a) => !(s.arrivals ?? []).includes(a.id) && (a.if ?? []).every((x) => evalCondition(s, c, x))) ?? null;

/** いま読んでいる、着いた時の場面 */
export const arrivalOf = (s: RunState, c: Content): ArrivalDef | null =>
  (s.arriving && c.locations.find((l) => l.id === s.locationId)?.arrivals?.find((a) => a.id === s.arriving)) || null;

/** 着いた時の場面の、結びの文を出しているあいだの挿絵。次に何かすると文が変わり、場所の絵に戻る */
export function arrivalIllust(s: RunState, c: Content): string | null {
  if (s.phase !== 'area' || s.arriving) return null;
  const last = s.arrivals?.at(-1);
  const a = last && c.locations.find((l) => l.id === s.locationId)?.arrivals?.find((x) => x.id === last);
  return (a && a.text === s.lastResult?.text && a.illust) || null;
}

/** イベントの、選択肢といっしょの文を出しているあいだの挿絵。選んだ結果を読むときは、結果の挿絵（なければ場所の絵） */
export function nodeIllust(s: RunState, c: Content): string | null {
  const ae = s.phase === 'event' ? s.event : null;
  if (!ae) return null;
  if (ae.result) return ae.result.illust ?? null;
  return c.events.find((e) => e.id === ae.eventId)?.nodes[ae.nodeId]?.illust ?? null;
}

/** 描写の mix の選び方：シード・時刻・場所・枠から決まる（ゲームの乱数は使わない。画面を見るだけでは変わらない） */
const mixIndex = (s: RunState, key: string, n: number): number => {
  const h = [...key].reduce((x, ch) => Math.imul(x, 31) + ch.charCodeAt(0), 7);
  return Math.floor(new Rng((s.seed ^ Math.imul(s.clock + 1, 2654435761) ^ h) >>> 0).next() * n);
};

/** 場所の描写。枠ごとに、条件に合う最初の1つ（mix なら、合うものから1つ）を選んで、並んだ順に3つまでつなげる */
export function areaText(s: RunState, c: Content, loc: LocationDef): string {
  const used = new Set<string>();
  const out: string[] = [];
  const fits = (l: AreaLine): boolean => (l.if ?? []).every((x) => evalCondition(s, c, x));
  for (const l of loc.lines ?? []) {
    if (out.length >= AREA_LINES_MAX) break;
    if (used.has(l.slot) || !fits(l)) continue;
    used.add(l.slot);
    const mix = l.mix ? (loc.lines ?? []).filter((x) => x.mix && x.slot === l.slot && fits(x)) : [l];
    out.push((mix[mixIndex(s, loc.id + l.slot, mix.length)] ?? l).text);
  }
  return out.length ? out.join('\n') : loc.description;
}

/**
 * レベルアップの演出（GDD C76）：特性や能力を選ぶ画面の前に出す1枚。
 * 選んでいないレベルアップがなければ null。戦闘やイベントの途中では、終わるまで出さない。
 */
export function levelCard(s: RunState, c: Content): { from: number; to: number; text: string } | null {
  if (s.player.pendingLevelUps <= 0 || (s.phase !== 'hub' && s.phase !== 'area')) return null;
  const to = s.player.level - s.player.pendingLevelUps + 1;
  const text = c.text.levelUp.filter((x) => x.level <= to).at(-1)?.text ?? '';
  return { from: to - 1, to, text };
}
