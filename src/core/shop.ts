/**
 * 物々交換の店（P4、GDD 3.5）。お金はなく、渡した物の価値を店主が帳面に「貸し」としてつける。
 * 品ぞろえと「欲しがる種類」は、ランのシードと「終えた依頼の数」だけで決まる。
 * ゲームの乱数を使わないので、店を開き直しても、再読み込みしても変わらない。
 */
import { byId } from './content';
import { Rng } from './rng';
import { addItem, addMaterial, addTime, canAddItem, type Ctx } from './rules';
import type { Content, InvEntry, RunState, ShopGoodsRef, ShopState, ShopWantedDef } from './types';

export function emptyShop(): ShopState {
  return { inside: false, visited: false, credit: 0, round: 0, bought: [] };
}

/** 品ぞろえの回：終えた依頼の数。依頼を1つ終えるたびに入れ替わる */
export function shopRound(s: RunState): number {
  return s.quests.filter((q) => q.done).length;
}

function roundRng(s: RunState, salt: number): Rng {
  return new Rng((s.seed ^ Math.imul(shopRound(s) + 1, 0x85ebca6b) ^ salt) >>> 0);
}

/** この回の品ぞろえ（買った枠も含む。slot は並びの番号） */
export function shopLineup(s: RunState, c: Content): ShopGoodsRef[] {
  const rng = roundRng(s, 0x51a7);
  const pool = c.shop.stock.slice();
  const out: ShopGoodsRef[] = [];
  while (out.length < c.shop.stockSize && pool.length > 0) {
    const i = rng.weighted(pool.map((g, idx) => ({ value: idx, weight: g.weight })));
    if (i === undefined) break;
    const [g] = pool.splice(i, 1);
    if (g) out.push({ kind: g.kind, id: g.id });
  }
  return out;
}

/** もう持っていった枠（品ぞろえの回が変わっていれば、なし） */
function boughtSlots(s: RunState): number[] {
  return s.shop.round === shopRound(s) ? s.shop.bought : [];
}

/** 店に残っている品物 */
export function shopStock(s: RunState, c: Content): { slot: number; ref: ShopGoodsRef }[] {
  const bought = boughtSlots(s);
  return shopLineup(s, c)
    .map((ref, slot) => ({ slot, ref }))
    .filter((x) => !bought.includes(x.slot));
}

/** この回に店主が欲しがっている種類 */
export function shopWanted(s: RunState, c: Content): ShopWantedDef | null {
  return roundRng(s, 0x3a11).weighted(c.shop.wanted.map((w) => ({ value: w, weight: 1 }))) ?? null;
}

export function goodsName(c: Content, ref: ShopGoodsRef): string {
  return ref.kind === 'item' ? byId(c.items, ref.id).name : byId(c.materials, ref.id).name;
}

/** 交換できる物か。大事な物・車の部品と強化・遺品（noTrade）はできない */
export function tradeable(c: Content, ref: ShopGoodsRef): boolean {
  if (ref.kind === 'material') return true;
  const def = byId(c.items, ref.id);
  return def.value !== undefined && !def.noTrade && def.category !== 'key' && def.category !== 'vehicle' && def.category !== 'base';
}

function baseValue(c: Content, ref: ShopGoodsRef): number {
  return ref.kind === 'item' ? (byId(c.items, ref.id).value ?? 0) : byId(c.materials, ref.id).value;
}

/** 崩壊による値段の倍率。shopSells=true なら店が出す値段（警察機能の崩壊の値上げを含む） */
export function priceMult(s: RunState, c: Content, ref: ShopGoodsRef, shopSells: boolean): number {
  let m = 1;
  for (const pm of c.shop.priceMods) {
    if (!s.worldChanges.includes(pm.worldChange)) continue;
    if (pm.shopSellOnly && !shopSells) continue;
    const hit = pm.all || (ref.kind === 'item' ? pm.items : pm.materials)?.includes(ref.id);
    if (hit) m *= pm.mult;
  }
  return m;
}

export function isWanted(c: Content, w: ShopWantedDef | null, ref: ShopGoodsRef): boolean {
  if (!w) return false;
  if (ref.kind === 'material') return w.materials.includes(ref.id);
  return w.items.includes(ref.id) || w.categories.includes(byId(c.items, ref.id).category);
}

/** 店の値段（もらうときに帳面から引かれる数） */
export function shopPrice(s: RunState, c: Content, ref: ShopGoodsRef): number {
  return Math.floor(baseValue(c, ref) * priceMult(s, c, ref, true));
}

/** 引き取りの値段（渡したときに帳面につく数）。耐久が減っていれば、その分だけ下がる。欲しがっている種類は満額 */
export function takeInValue(s: RunState, c: Content, ref: ShopGoodsRef, entry?: InvEntry): number {
  let v = baseValue(c, ref) * priceMult(s, c, ref, false);
  if (ref.kind === 'item' && entry?.durability !== undefined) {
    const max = byId(c.items, ref.id).durability ?? entry.durability;
    if (max > 0) v = (v * entry.durability) / max;
  }
  const rate = isWanted(c, shopWanted(s, c), ref) ? 1 : c.shop.buyRate;
  return Math.max(1, Math.floor(v * rate));
}

const fill = (t: string, item: string, value: number): string => t.replaceAll('{item}', item).replaceAll('{value}', String(value));

// ---------------------------------------------------------------- 操作（engine から呼ぶ）

export function canEnterShop(s: RunState, c: Content): boolean {
  return s.phase === 'area' && s.locationId === c.shop.location && !s.shop.inside;
}

/** 店に入る（10分、絶望値は変わらない）。返り値は本文 */
export function enterShop(ctx: Ctx): string {
  const { s, c } = ctx;
  if (!canEnterShop(s, c)) throw new Error('店に入れない');
  addTime(ctx, c.shop.visitMinutes);
  s.shop.inside = true;
  const first = !s.shop.visited;
  s.shop.visited = true;
  const w = shopWanted(s, c);
  return `${first ? c.shop.texts.enter : c.shop.texts.again}${w ? `\n\n${w.line}` : ''}`;
}

export function leaveShop(ctx: Ctx): string {
  ctx.s.shop.inside = false;
  return ctx.c.shop.texts.leave;
}

/** 渡せる物か（理由つき）。装備中の物は、外してから */
export function sellCheck(s: RunState, c: Content, ref: ShopGoodsRef, have: number): { ok: boolean; reason?: string } {
  if (!s.shop.inside) return { ok: false, reason: '店の中ではない' };
  if (have <= 0) return { ok: false, reason: '持っていない' };
  if (!tradeable(c, ref)) return { ok: false, reason: '手放せない物' };
  return { ok: true };
}

/** 1つ渡して、帳面に貸しをつける */
export function sell(ctx: Ctx, cmd: { kind: 'item'; index: number } | { kind: 'material'; id: string }): string {
  const { s, c } = ctx;
  let ref: ShopGoodsRef;
  let value: number;
  if (cmd.kind === 'item') {
    const entry = s.inventory[cmd.index];
    if (!entry) throw new Error('その持ち物はない');
    ref = { kind: 'item', id: entry.itemId };
    const ck = sellCheck(s, c, ref, entry.qty);
    if (!ck.ok) throw new Error(ck.reason ?? '渡せない');
    value = takeInValue(s, c, ref, entry);
    entry.qty -= 1;
    if (entry.qty <= 0) s.inventory.splice(cmd.index, 1);
  } else {
    ref = { kind: 'material', id: cmd.id };
    const ck = sellCheck(s, c, ref, s.materials[cmd.id] ?? 0);
    if (!ck.ok) throw new Error(ck.reason ?? '渡せない');
    value = takeInValue(s, c, ref);
    s.materials[cmd.id] = (s.materials[cmd.id] ?? 0) - 1;
  }
  const wanted = isWanted(c, shopWanted(s, c), ref);
  s.shop.credit += value;
  const name = goodsName(c, ref);
  ctx.changes.push(`${name} −1`, `帳面の貸し +${value}（${s.shop.credit}）`);
  return fill(wanted ? c.shop.texts.sellWanted : c.shop.texts.sell, name, value);
}

/** もらえるか（理由つき） */
export function buyCheck(s: RunState, c: Content, slot: number): { ok: boolean; reason?: string } {
  if (!s.shop.inside) return { ok: false, reason: '店の中ではない' };
  const g = shopStock(s, c).find((x) => x.slot === slot);
  if (!g) return { ok: false, reason: 'もう品物がない' };
  if (s.shop.credit < shopPrice(s, c, g.ref)) return { ok: false, reason: '貸しが足りない' };
  if (g.ref.kind === 'item' && !canAddItem(s, c, g.ref.id)) return { ok: false, reason: '持ち物がいっぱい' };
  if (g.ref.kind === 'material' && (s.materials[g.ref.id] ?? 0) >= byId(c.materials, g.ref.id).stackLimit) return { ok: false, reason: '素材袋がいっぱい' };
  return { ok: true };
}

/** 品物を1つもらい、帳面から引く */
export function buy(ctx: Ctx, slot: number): string {
  const { s, c } = ctx;
  const ck = buyCheck(s, c, slot);
  if (!ck.ok) throw new Error(ck.reason ?? 'もらえない');
  const g = shopStock(s, c).find((x) => x.slot === slot);
  if (!g) throw new Error('もう品物がない');
  const price = shopPrice(s, c, g.ref);
  if (s.shop.round !== shopRound(s)) {
    s.shop.round = shopRound(s);
    s.shop.bought = [];
  }
  s.shop.bought.push(slot);
  s.shop.credit -= price;
  if (g.ref.kind === 'item') addItem(ctx, g.ref.id, 1);
  else addMaterial(ctx, g.ref.id, 1);
  ctx.changes.push(`帳面の貸し −${price}（${s.shop.credit}）`);
  return fill(c.shop.texts.buy, goodsName(c, g.ref), price);
}
