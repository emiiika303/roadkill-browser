/**
 * セーブデータの入れ物と検証（GDD 16.3）。DOMや保存先には触らない純粋な関数だけを置く。
 * 実際の保存（IndexedDB）は src/ui/store.ts。
 */
import { MEAL_MINUTES } from './rules';
import type { Content, Phase, RunState } from './types';
import { CONTENT_VERSION, GAME_VERSION, RNG_VERSION, SAVE_SCHEMA_VERSION } from './version';

export interface SaveFile {
  kind: 'roadkill-run';
  schemaVersion: number;
  contentVersion: number;
  rngVersion: number;
  gameVersion: string;
  revision: number;
  run: RunState;
}

export function wrapRun(run: RunState): SaveFile {
  return {
    kind: 'roadkill-run',
    schemaVersion: SAVE_SCHEMA_VERSION,
    contentVersion: CONTENT_VERSION,
    rngVersion: RNG_VERSION,
    gameVersion: GAME_VERSION,
    revision: run.revision,
    run,
  };
}

export type ParseResult = { ok: true; save: SaveFile } | { ok: false; reason: string };

const PHASES: Phase[] = ['prologue', 'hub', 'area', 'event', 'combat', 'notice', 'result'];

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isStrArr = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === 'string');

/**
 * P2（形の版2・データの版2）の途中データを、P3の形に直す。仲間・感染・断片は「まだない」状態で始める。
 * 直せない形なら、そのまま返す（あとの検証で読み込まない）。
 */
function migrate(raw: Record<string, unknown>): Record<string, unknown> {
  let data = raw;
  // P2（形2・データ2）→ P3（形3・データ3）：仲間・感染・断片
  if (data['schemaVersion'] === 2 && data['contentVersion'] === 2) {
    const run = data['run'];
    if (!isObj(run) || !isObj(run['player'])) return data;
    const player = { infection: null, infectionBank: 0, suppressedUntil: 0, biteCareUsed: false, ...run['player'] };
    const next = { companions: [], fragments: [], carry: { fragments: [], decoded: [] }, seenEnemies: [], ...run, player, contentVersion: 3 };
    data = { ...data, schemaVersion: 3, contentVersion: 3, run: next };
  }
  // P3（形3・データ3）→ P3手直し（形4・データ4）：レベルアップの特性
  if (data['schemaVersion'] === 3 && data['contentVersion'] === 3) {
    const run = data['run'];
    if (!isObj(run) || !isObj(run['player'])) return data;
    const player = { levelTraits: [], ...run['player'] };
    data = { ...data, schemaVersion: 4, contentVersion: 4, run: { ...run, player, contentVersion: 4 } };
  }
  // P3手直し（形4・データ4）→ P4（形5・データ5）：物々交換の店（帳面は空、品ぞろえはシードから決まる）
  if (data['schemaVersion'] === 4 && data['contentVersion'] === 4) {
    const run = data['run'];
    if (!isObj(run)) return data;
    const shop = { inside: false, visited: false, credit: 0, round: 0, bought: [] };
    data = { ...data, schemaVersion: 5, contentVersion: 5, run: { shop, ...run, contentVersion: 5 } };
  }
  // P4（形5・データ5）→ 形6・データ6：食料と水をかばんから素材へ。空腹と渇きをなくし、料理を足した（GDD C80）
  if (data['schemaVersion'] === 5 && data['contentVersion'] === 5) {
    const run = data['run'];
    if (!isObj(run)) return data;
    data = { ...data, schemaVersion: 6, contentVersion: 6, run: { ...foodToMaterials(run), contentVersion: 6 } };
  }
  return data;
}

/** かばんと物置の食料・水を、素材袋に移す。上限を超えても捨てない（減るまで、新しくは拾えないだけ） */
function foodToMaterials(run: Record<string, unknown>): Record<string, unknown> {
  const MOVED: Record<string, string> = { c_food: 'food', c_water: 'water' };
  const { nextWaterAt: _w, nextFoodAt: _f, ...rest } = run;
  const materials: Record<string, unknown> = isObj(run['materials']) ? { ...run['materials'] } : {};
  const keep = (list: unknown): unknown => {
    if (!Array.isArray(list)) return list;
    return list.filter((e: unknown) => {
      const to = isObj(e) ? MOVED[String(e['itemId'])] : undefined;
      if (!to || !isObj(e)) return true;
      const have = materials[to];
      materials[to] = (isNum(have) ? have : 0) + (isNum(e['qty']) ? e['qty'] : 1);
      return false;
    });
  };
  const out: Record<string, unknown> = { ...rest, inventory: keep(run['inventory']) };
  if (isObj(run['base'])) out['base'] = { ...run['base'], storage: keep(run['base']['storage']) };
  if (isObj(run['materials'])) out['materials'] = materials;
  if (isStrArr(run['knownRecipes'])) out['knownRecipes'] = [...new Set([...run['knownRecipes'], 'r_onigiri', 'r_tea', 'r_zosui', 'r_bento'])];
  if (isObj(run['stats'])) {
    const { food: _a, water: _b, hungry: _c, thirsty: _d, ...stats } = run['stats'];
    out['stats'] = stats;
  }
  return out;
}

/** 料理の見直し（GDD C97）の前のセーブ：弁当の「次の戦闘だけ」を時間で効く形に直し、あとから足した基本の作り方を覚えさせる */
function refreshMeals(run: Record<string, unknown>, c: Content): Record<string, unknown> {
  let out = run;
  const p = run['player'];
  if (isObj(p) && 'mealAp' in p) {
    const { mealAp: _ap, ...player } = p;
    out = { ...out, player: { ...player, meal: { itemId: 'c_bento', until: (isNum(run['clock']) ? run['clock'] : 0) + MEAL_MINUTES } } };
  }
  const known = run['knownRecipes'];
  if (isStrArr(known)) {
    const lack = c.recipes.filter((r) => r.basic && r.kitchen && !known.includes(r.id)).map((r) => r.id);
    if (lack.length) out = { ...out, knownRecipes: [...known, ...lack] };
  }
  return out;
}

/** もう使わなくなった大事な物（前の版のセーブに残っていることがある） */
const RETIRED_ITEMS = ['k_chime_key'];

/** 途中の場面（戦いのあとに戻る場面も）が、作り直しでなくなっているか */
function sceneIsGone(run: Record<string, unknown>, c: Content): boolean {
  const ev = run['event'];
  if (!isObj(ev)) return false;
  const def = c.events.find((x) => x.id === ev['eventId']);
  if (!def) return true;
  const missing = (id: unknown): boolean => typeof id === 'string' && !def.nodes[id];
  const combat = run['combat'];
  return missing(ev['nodeId']) || (typeof ev['next'] === 'string' && !ev['next'].startsWith('@') && missing(ev['next'])) || (isObj(combat) && missing(combat['onWin']));
}

/**
 * 作り直した依頼（段階やイベントが変わったもの）の途中データを直す。
 * 知らない段階にいる依頼は、最初の段階から。なくなった場面の途中だったら、場面の外に戻す。
 * 前の寄り道（サブ）で手に入れた大事な物は、新しい謎の答えになってしまうので外す。
 * ほかの依頼・持ち物・時間はそのまま。
 */
function resetRebuiltQuests(run: Record<string, unknown>, c: Content): Record<string, unknown> {
  const quests = run['quests'];
  if (!Array.isArray(quests)) return run;
  let changed = false;
  const dropped = new Set<string>(RETIRED_ITEMS);
  const next = quests.map((q: unknown) => {
    if (!isObj(q)) return q;
    const def = c.quests.find((x) => x.id === q['questId']);
    if (!def) return q;
    let out = q;
    if (!q['done'] && !def.stages.some((st) => st.id === q['stageId'])) {
      out = { ...out, stageId: def.stages[0]?.id ?? null };
      for (const t of def.mystery?.truths ?? []) dropped.add(t.itemId);
    }
    if (!def.sub && q['sub'] !== 'hidden') {
      out = { ...out, sub: 'hidden', subStageId: null };
      for (const t of def.mystery?.truths ?? []) dropped.add(t.itemId);
    }
    if (out !== q) changed = true;
    return out;
  });
  const inv = run['inventory'];
  const isDropped = (e: unknown): boolean => isObj(e) && dropped.has(String(e['itemId']));
  const lostScene = sceneIsGone(run, c);
  if (!changed && !lostScene && !(Array.isArray(inv) && inv.some(isDropped))) return run;
  const fixed: Record<string, unknown> = { ...run, quests: next };
  if (Array.isArray(inv)) fixed['inventory'] = inv.filter((e: unknown) => !isDropped(e));
  if (lostScene) {
    fixed['event'] = null;
    fixed['combat'] = null;
    if (run['phase'] === 'event' || run['phase'] === 'combat') fixed['phase'] = run['locationId'] === 'base' ? 'hub' : 'area';
  }
  return fixed;
}

/**
 * 読み込んだデータを確かめる。版が違う・形が壊れている・知らないidがある場合は使わない。
 * P2の途中データは、P3の形に直してから読む。P1の途中データは引き継がない。
 */
export function parseSave(raw: unknown, c: Content): ParseResult {
  if (!isObj(raw) || raw['kind'] !== 'roadkill-run') return { ok: false, reason: 'ROADKILLのセーブデータではありません' };
  const data = migrate(raw);
  if (data['schemaVersion'] !== SAVE_SCHEMA_VERSION) return { ok: false, reason: `セーブの形の版が違います（${String(data['schemaVersion'])}）` };
  if (data['contentVersion'] !== CONTENT_VERSION) return { ok: false, reason: 'ゲームの版が違うため読み込めません' };
  if (data['rngVersion'] !== RNG_VERSION) return { ok: false, reason: '乱数の版が違うため読み込めません' };
  if (!isObj(data['run'])) return { ok: false, reason: 'ランのデータがありません' };
  const run = refreshMeals(resetRebuiltQuests(data['run'], c), c);
  const problem = checkRun(run, c);
  if (problem) return { ok: false, reason: `データが壊れています（${problem}）` };
  return { ok: true, save: { ...data, run } as unknown as SaveFile };
}

function checkRun(r: Record<string, unknown>, c: Content): string | null {
  const has = (list: { id: string }[], id: unknown): boolean => typeof id === 'string' && list.some((x) => x.id === id);
  if (r['contentVersion'] !== CONTENT_VERSION) return 'contentVersion';
  if (typeof r['runId'] !== 'string') return 'runId';
  if (!PHASES.includes(r['phase'] as Phase)) return 'phase';
  for (const k of ['seed', 'clock', 'despair', 'revision']) if (!isNum(r[k])) return k;
  const rng = r['rng'];
  if (!isObj(rng) || rng['algorithm'] !== 'mulberry32' || !isNum(rng['state'])) return 'rng';
  if (!has(c.locations, r['locationId'])) return 'locationId';
  if (!has(c.calamities, r['calamityId'])) return 'calamityId';
  if (!has(c.vehicles, r['vehicleId'])) return 'vehicleId';
  const p = r['player'];
  if (!isObj(p) || !isNum(p['hp']) || !isNum(p['mind']) || !isNum(p['level'])) return 'player';
  const meal = p['meal'];
  if (meal !== undefined && !(isObj(meal) && isNum(meal['until']) && has(c.items, meal['itemId']))) return 'meal';
  const ch = c.characters.find((x) => x.id === p['characterId']);
  if (!ch || !ch.traitSets.some((t) => t.id === p['traitSetId'])) return 'character';
  if (!Array.isArray(r['inventory']) || !r['inventory'].every((e) => isObj(e) && has(c.items, e['itemId']))) return 'inventory';
  if (!isStrArr(r['parts']) || !r['parts'].every((id) => has(c.parts, id))) return 'parts';
  if (!isStrArr(r['worldChanges']) || !r['worldChanges'].every((id) => has(c.worldChanges, id))) return 'worldChanges';
  if (!isStrArr(r['knownRecipes']) || !r['knownRecipes'].every((id) => has(c.recipes, id))) return 'knownRecipes';
  const qs = r['quests'];
  if (!Array.isArray(qs) || qs.length === 0) return 'quests';
  for (const q of qs) {
    if (!isObj(q)) return 'quests';
    const def = c.quests.find((x) => x.id === q['questId']);
    if (!def) return `quest ${String(q['questId'])}`;
    // 前の版のセーブにはない（＝もう見つけている）。あるなら、数え方がそろっていなければならない
    const lead = q['lead'];
    if (lead !== undefined && !(isObj(lead) && [lead['at'], lead['count'], lead['order']].every(isNum))) return `quest ${def.id} lead`;
    if (q['stageId'] !== null && !def.stages.some((st) => st.id === q['stageId'])) return `quest ${def.id} stage`;
  }
  const omen = r['pendingOmen'];
  if (omen !== undefined && !(isObj(omen) && has(c.quests, omen['questId']) && (omen['index'] === 0 || omen['index'] === 1))) return 'pendingOmen';
  const finds = r['pendingFinds'];
  if (finds !== undefined && !(isObj(finds) && Array.isArray(finds['finds']) && finds['finds'].every((x) => isObj(x) && isNum(x['qty']) && has(x['kind'] === 'item' ? c.items : c.materials, x['id'])))) return 'pendingFinds';
  const seen = r['areaExplores'];
  if (seen !== undefined && !(isObj(seen) && Object.values(seen).every(isNum))) return 'areaExplores';
  const v = r['vehicle'];
  if (!isObj(v) || typeof v['repaired'] !== 'boolean' || !isStrArr(v['upgrades'])) return 'vehicle';
  const ev = r['event'];
  if (ev !== null && (!isObj(ev) || !has(c.events, ev['eventId']))) return 'event';
  const cb = r['combat'];
  if (cb !== null && (!isObj(cb) || !Array.isArray(cb['enemies']) || !cb['enemies'].every((e) => isObj(e) && has(c.enemies, e['enemyId'])))) return 'combat';
  // リザルト用の記録：前の版のセーブにはない項目がある（「記録なし」と出す）。あるなら数でなければならない
  if (isObj(r['stats']) && !Object.values(r['stats']).every((v) => v === undefined || isNum(v))) return 'stats';
  if (!isObj(r['base']) || !isObj(r['stats']) || !isObj(r['flags'])) return 'base';
  if (!(p['infection'] === null || isNum(p['infection'])) || !isNum(p['infectionBank']) || !isNum(p['suppressedUntil'])) return 'infection';
  if (!Array.isArray(p['levelTraits']) || !p['levelTraits'].every((id) => has(c.levelTraits, id))) return 'levelTraits';
  const comps = r['companions'];
  if (!Array.isArray(comps) || !comps.every((x) => isObj(x) && has(c.companions, x['id']) && isNum(x['trust']) && isNum(x['fear']))) return 'companions';
  if (!isStrArr(r['fragments']) || !r['fragments'].every((id) => has(c.fragments, id))) return 'fragments';
  const carry = r['carry'];
  if (!isObj(carry) || !isStrArr(carry['fragments']) || !isStrArr(carry['decoded'])) return 'carry';
  if (!isStrArr(r['seenEnemies'])) return 'seenEnemies';
  // 画面や計算がそのまま使う項目。欠けていると、開いたあとで止まってしまう
  for (const k of ['despairReductionTotal', 'craftMinutesBank']) if (!isNum(r[k])) return k;
  for (const k of ['equipment', 'materials', 'echoKnown', 'areaNoise', 'eventCounts']) if (!isObj(r[k])) return k;
  for (const k of ['decoded', 'notices', 'log']) if (!Array.isArray(r[k])) return k;
  const shop = r['shop'];
  if (!isObj(shop) || typeof shop['inside'] !== 'boolean' || !isNum(shop['credit']) || !isNum(shop['round']) || !Array.isArray(shop['bought'])) return 'shop';
  return null;
}
