/**
 * 探索で見つかる物（GDD C83）。純粋な関数。
 * 何が見つかるかは、シード・場所・その場所での探索の回数だけで決まる。ゲームの乱数は使わないので、
 * 読み直しても、先にほかの行動をしても変わらない。
 */
import { byId } from './content';
import { Rng } from './rng';
import { areaRisk, lootWeights, traitsOf } from './rules';
import type { Content, Find, RunState } from './types';

/** 探索1回で、物が見つかる確率 */
export const FIND_CHANCE = 0.7;
/** この危険度から上の場所では、2つ見つかる */
export const RICH_RISK = 4;
const FIND_SALT = 0x0f1d5eed;

/** この場所での、nth 回目（1から）の探索で見つかる物。何もなければ空 */
export function rollFinds(s: RunState, c: Content, area: string, nth: number): Find[] {
  const at = c.locations.findIndex((l) => l.id === area) + 1;
  const rng = new Rng((s.seed ^ FIND_SALT ^ Math.imul(at, 0x9e3779b1) ^ Math.imul(nth, 0x85ebca6b)) >>> 0);
  // 1つ目の数は、シードの近いもの同士で似るので使わない
  rng.next();
  if (rng.next() >= FIND_CHANCE) return [];
  const table = lootWeights(s, c, byId(c.locations, area).lootPool);
  const out: Find[] = [];
  const add = (x: Find | undefined): void => {
    if (!x) return;
    const same = out.find((o) => o.kind === x.kind && o.id === x.id);
    if (same) same.qty += x.qty;
    else out.push({ kind: x.kind, id: x.id, qty: x.qty });
  };
  for (let i = 0; i < (areaRisk(s, c, area) >= RICH_RISK ? 2 : 1); i++) add(rng.weighted(table));
  // ［目ざとさ］［買い出し上手］［目利き］
  for (const x of traitsOf(s, c, 'lootExtra')) if (rng.next() < x.chance) add(rng.weighted(table));
  for (const x of traitsOf(s, c, 'findExtra')) if ((!x.area || x.area === area) && rng.next() < x.chance) add({ kind: x.kind, id: x.id, qty: 1 });
  return out;
}

const findName = (c: Content, x: { kind: Find['kind']; id: string }): string => (x.kind === 'item' ? byId(c.items, x.id) : byId(c.materials, x.id)).name;

/** 地図に出す「見つかりやすい物」。崩壊で減った分も反映する */
export function easyFinds(s: RunState, c: Content, area: string, n = 3): string[] {
  return [...lootWeights(s, c, byId(c.locations, area).lootPool)]
    .sort((a, b) => b.weight - a.weight)
    .slice(0, n)
    .map((x) => findName(c, x.value));
}

/** 素材が見つかりやすい場所（見つかりやすい順に2つまで）。足りない素材の横に出す */
export function whereToFind(s: RunState, c: Content, materialId: string, n = 2): string[] {
  return c.locations
    .filter((l) => l.kind === 'area')
    .map((l) => ({ name: l.name.replace(/（.*）/, ''), weight: lootWeights(s, c, l.lootPool).find((x) => x.value.kind === 'material' && x.value.id === materialId)?.weight ?? 0 }))
    .filter((x) => x.weight > 0)
    .sort((a, b) => b.weight - a.weight)
    .slice(0, n)
    .map((x) => x.name);
}
