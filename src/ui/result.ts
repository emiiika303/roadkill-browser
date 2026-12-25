/**
 * リザルト画面の記録の表（GDD C71、純粋な関数）。
 * 点数・ランク・戦いの強さをほめる記録は出さない（倒した相手は、病気の人だった）。
 * 前の版のセーブから続けたランで、数えていなかったものは「記録なし」と出す。
 */
import { companionDef, presentCompanions } from '../core/companions';
import { byId } from '../core/content';
import { knownFragments, partsCount, START_CLOCK } from '../core/engine';
import { questFound } from '../core/leads';
import { areaName, noteLine } from './plan';
import type { Content, RunState } from '../core/types';

export interface RecordRow {
  label: string;
  value: string;
  /** 長い行：見出しの下に中身を出す */
  long?: boolean;
}

export const NO_RECORD = '記録なし';
const NONE = 'なし';
/** 「商店街（駅前通り）」→「商店街」 */
const short = (name: string): string => name.replace(/（.*）/, '');
const count = (n: number | undefined, unit: string): string => (n === undefined ? NO_RECORD : `${n}${unit}`);

/** 生きのびた時間：「2日と7時間」。1時間に満たなければ分で出す */
export function survivedText(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const d = Math.floor(h / 24);
  if (h === 0) return `${minutes}分`;
  return [d ? `${d}日` : '', h % 24 ? `${h % 24}時間` : ''].filter(Boolean).join('と');
}

/** 通った脱出ルート（脱出の途中で倒れたときも）。なければ null */
export const routeOf = (s: RunState, c: Content) => c.escapeRoutes.find((r) => r.id === s.outcome?.routeId) ?? null;

/** 最後の場所。脱出したときは、通った道 */
export function lastPlace(s: RunState, c: Content): string {
  return short(routeOf(s, c)?.name ?? byId(c.locations, s.locationId).name);
}

export function endingTitleOf(s: RunState, c: Content): string {
  const name = c.endings.find((e) => e.id === s.outcome?.endingId)?.name ?? '';
  return `${s.outcome?.kind === 'clear' ? '脱出' : '敗北'}：${name}`;
}

/** 最初に見せる記録。unlocked は、今回新しく解放したキャラのid */
export function recordMain(s: RunState, c: Content, unlocked: readonly string[] = []): RecordRow[] {
  const st = s.stats;
  const clear = s.outcome?.kind === 'clear';
  const mates = presentCompanions(s).map((x) => companionDef(c, x.id).name);
  const tags = (s.outcome?.tags ?? []).map((id) => byId(c.endings, id).name);
  return [
    { label: '結末', value: endingTitleOf(s, c) },
    { label: clear ? '通った道' : '最後の場所', value: lastPlace(s, c) + (!clear && routeOf(s, c) ? '（脱出の途中）' : '') },
    { label: '生きのびた時間', value: survivedText(s.clock - START_CLOCK) },
    { label: '最後の絶望値', value: `${s.despair}%（最高 ${count(st.despairMax, '%')}）` },
    // 前の版では、人間と合わせた数しか数えていない
    { label: '倒した感染者', value: st.echoes === undefined && st.kills > 0 ? `${NO_RECORD}（人間と合わせて${st.kills}人）` : count(st.echoes ?? 0, '人') },
    ...(st.humans === 0 ? [] : [{ label: '手にかけた人間', value: count(st.humans, '人') }]),
    { label: '口にした食料・水', value: st.food === undefined || st.water === undefined ? NO_RECORD : `食料 ${st.food}・水 ${st.water}` },
    { label: '一緒にいた仲間', value: mates.join('、') || NONE },
    ...unlocked.map((id) => ({ label: '新しく解放', value: `${byId(c.characters, id).name}（キャラ選択で選べる）`, long: true })),
    ...(tags.length ? [{ label: 'ほかに達成した結末', value: tags.join('、'), long: true }] : []),
  ];
}

const ROUTE_NAME = { special: 'A', normal: 'B', cost: 'C' } as const;

/** 「くわしく」で見せる記録 */
export function recordMore(s: RunState, c: Content): { rows: RecordRow[]; quests: RecordRow[] } {
  const st = s.stats;
  const gone = s.companions
    .filter((x) => x.status === 'left' || x.status === 'lost')
    .map((x) => `${companionDef(c, x.id).name}（${x.status === 'lost' ? '感染した' : '去った'}）`);
  const { shades, shadesPassed, hungry, thirsty } = st;
  return {
    rows: [
      { label: '帰ってこなかった仲間', value: gone.join('、') || NONE },
      { label: '影との遭遇', value: shades === undefined || shadesPassed === undefined ? NO_RECORD : shades ? `${shades}回（戦わずに済んだ ${shadesPassed}回）` : NONE, long: !!shades },
      {
        label: '飢えと渇き',
        value: hungry === undefined || thirsty === undefined ? NO_RECORD : hungry + thirsty ? `がまん ${hungry + thirsty}回（食料 ${hungry}・水 ${thirsty}）` : NONE,
        long: !!hungry || !!thirsty,
      },
      { label: '真相の断片', value: `${knownFragments(s).length}/${c.fragments.length}（今回 ${s.fragments.length}）` },
      { label: '解読した感染者', value: `${s.decoded.length}種` },
      { label: 'レベル', value: `${s.player.level}` },
      { label: '集めた部品', value: partsCount(s, c) },
      { label: '探索', value: `${st.explores}回` },
      { label: '戦闘', value: `${st.battles}回` },
      { label: '逃走', value: `${st.fled}回` },
      { label: '制作', value: `${st.crafted}回` },
    ],
    quests: s.quests.map((q) => {
      const def = byId(c.quests, q.questId);
      const e = q.endingId ? def.endings.find((x) => x.id === q.endingId) : undefined;
      if (!questFound(q)) return { label: `？　${areaName(c, def.area)}`, value: `${noteLine(def.note)}見つけられなかった`, long: true };
      return { label: def.title, value: e ? `${ROUTE_NAME[e.id]}「${e.title}」` : 'たどり着けなかった', long: true };
    }),
  };
}
