/**
 * 周回の記録（メタ進行、GDD 14.2）。ランをまたいで残るのは、図鑑・記録・真相の断片・解放だけ。
 * 基礎能力の永続的な強化はしない。DOMや保存先には触らない純粋な関数だけを置く（保存は src/ui/store.ts）。
 */
import type { CharacterDef, Content, RunState } from './types';

export interface MetaState {
  kind: 'roadkill-meta';
  version: 1;
  /** 図鑑：正体が分かったエコーズ（次のランでも最初から解読済み） */
  decoded: string[];
  /** 図鑑：出会ったエコーズ */
  seen: string[];
  /** 真相の断片 */
  fragments: string[];
  /** 達成した結末（タグを含む） */
  endings: string[];
  /** クエストごとの、たどり着いた結末（normal・special・cost） */
  questEndings: Record<string, string[]>;
  /** 出会ったイベント */
  events: string[];
  /** 出会った仲間 */
  companions: string[];
  /** 「呼ぶ者」として再会した仲間（図鑑の「知人」欄） */
  friends: string[];
  /** 解放したキャラ */
  unlocked: string[];
  runs: number;
  clears: number;
  /** 回数を数えたラン（同じランを二重に数えない） */
  recordedRuns: string[];
}

export function emptyMeta(): MetaState {
  return {
    kind: 'roadkill-meta',
    version: 1,
    decoded: [],
    seen: [],
    fragments: [],
    endings: [],
    questEndings: {},
    events: [],
    companions: [],
    friends: [],
    unlocked: [],
    runs: 0,
    clears: 0,
    recordedRuns: [],
  };
}

const union = (a: string[], b: readonly string[]): string[] => {
  const out = a.slice();
  for (const x of b) if (!out.includes(x)) out.push(x);
  return out;
};

/** 解放の条件を満たしているか（解放条件のないキャラは最初から選べる） */
export function isUnlocked(meta: MetaState, ch: CharacterDef): boolean {
  if (!ch.unlock) return true;
  return meta.unlocked.includes(ch.id);
}

/** 解放条件の進み具合（記録画面用） */
export function unlockProgress(meta: MetaState, ch: CharacterDef): { have: number; need: number } | null {
  if (!ch.unlock) return null;
  return { have: meta.fragments.length, need: ch.unlock.count };
}

/** 新しいランに引き継ぐもの */
export function carryOf(meta: MetaState): RunState['carry'] {
  return { fragments: meta.fragments.slice(), decoded: meta.decoded.slice() };
}

/**
 * ランの記録を周回の記録にまとめる。何度呼んでも同じ結果になる（同じランを二重に数えない）。
 * ランの途中でも呼べる（途中でやめても、見つけた断片や図鑑は残る）。
 */
export function mergeRun(meta: MetaState, run: RunState, c: Content): { meta: MetaState; newlyUnlocked: string[] } {
  const m: MetaState = structuredClone(meta);
  m.decoded = union(m.decoded, run.decoded);
  m.seen = union(m.seen, run.seenEnemies);
  m.fragments = union(m.fragments, run.fragments);
  m.events = union(m.events, Object.keys(run.eventCounts));
  m.companions = union(m.companions, run.companions.map((x) => x.id));
  const callers = c.companions.filter((cp) => run.seenEnemies.includes(cp.callerEnemyId)).map((cp) => cp.id);
  m.friends = union(m.friends, callers);
  for (const q of run.quests) {
    if (!q.done || !q.endingId) continue;
    m.questEndings[q.questId] = union(m.questEndings[q.questId] ?? [], [q.endingId]);
  }
  if (run.phase === 'result' && run.outcome && !m.recordedRuns.includes(run.runId)) {
    m.recordedRuns = [...m.recordedRuns, run.runId].slice(-50);
    m.runs++;
    if (run.outcome.kind === 'clear') m.clears++;
    m.endings = union(m.endings, [run.outcome.endingId, ...(run.outcome.tags ?? [])]);
  }
  const newlyUnlocked: string[] = [];
  for (const ch of c.characters) {
    if (!ch.unlock || m.unlocked.includes(ch.id)) continue;
    if (ch.unlock.type === 'fragments' && m.fragments.length >= ch.unlock.count) {
      m.unlocked.push(ch.id);
      newlyUnlocked.push(ch.id);
    }
  }
  return { meta: m, newlyUnlocked };
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const strs = (v: unknown, known?: (id: string) => boolean): string[] =>
  Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string' && (!known || known(x))))] : [];
const count = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);

/** 保存されていた記録を読む。知らないidは捨て、壊れていたら空の記録にする（例外は投げない） */
export function parseMeta(data: unknown, c: Content): MetaState {
  if (!isObj(data) || data['kind'] !== 'roadkill-meta' || data['version'] !== 1) return emptyMeta();
  const enemy = (id: string): boolean => c.enemies.some((e) => e.id === id);
  const qe: Record<string, string[]> = {};
  const rawQe = data['questEndings'];
  if (isObj(rawQe)) {
    for (const [k, v] of Object.entries(rawQe)) if (c.quests.some((q) => q.id === k)) qe[k] = strs(v, (x) => ['normal', 'special', 'cost'].includes(x));
  }
  return {
    kind: 'roadkill-meta',
    version: 1,
    decoded: strs(data['decoded'], enemy),
    seen: strs(data['seen'], enemy),
    fragments: strs(data['fragments'], (id) => c.fragments.some((f) => f.id === id)),
    endings: strs(data['endings'], (id) => c.endings.some((e) => e.id === id)),
    questEndings: qe,
    events: strs(data['events'], (id) => c.events.some((e) => e.id === id)),
    companions: strs(data['companions'], (id) => c.companions.some((x) => x.id === id)),
    friends: strs(data['friends'], (id) => c.companions.some((x) => x.id === id)),
    unlocked: strs(data['unlocked'], (id) => c.characters.some((x) => x.id === id)),
    runs: count(data['runs']),
    clears: count(data['clears']),
    recordedRuns: strs(data['recordedRuns']).slice(-50),
  };
}
