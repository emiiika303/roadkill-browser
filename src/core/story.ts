/**
 * 物語の見せ方（純粋な関数）：場面のページ、クエストの後日談、状況で変わる場所の描写。
 * どれも状態を読むだけで、状態も乱数も変えない。
 */
import { evalCondition } from './rules';
import type { Content, LocationDef, PageDef, QuestEndingDef, RunState } from './types';

/** 結末の知らせの見出し */
export const endingTitle = (e: QuestEndingDef): string => `結末（${e.route}ルート）：${e.title}`;

/** いまの状態で出すページ（条件に合わないページは飛ばす） */
export const shownPages = (s: RunState, c: Content, pages: readonly PageDef[]): PageDef[] => pages.filter((p) => (p.if ?? []).every((x) => evalCondition(s, c, x)));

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

/** 場所の描写。枠ごとに、条件に合う最初の1つを選んで、並んだ順に3つまでつなげる */
export function areaText(s: RunState, c: Content, loc: LocationDef): string {
  const used = new Set<string>();
  const out: string[] = [];
  for (const l of loc.lines ?? []) {
    if (out.length >= AREA_LINES_MAX) break;
    if (used.has(l.slot) || !(l.if ?? []).every((x) => evalCondition(s, c, x))) continue;
    used.add(l.slot);
    out.push(l.text);
  }
  return out.length ? out.join('\n') : loc.description;
}
