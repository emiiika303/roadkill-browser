/**
 * 拠点の部屋と、エリアの行動のタイル（純粋な関数）。
 * 名前は短く、下の行には、選ぶ前に知りたいこと（時間・絶望値・必要な物・できないわけ）だけを書く。
 */
import { companionDef, presentCompanions } from '../core/companions';
import { byId } from '../core/content';
import {
  availableQuestStages,
  BARRICADE_COST,
  BARRICADE_MAX,
  BASE_ACTIONS,
  canBaseAction,
  canRepair,
  canRest,
  EXPLORE_MINUTES,
  exploreDespair,
  partsCount,
  QUEST_SCENE_MINUTES,
  repairMinutes,
  repairMod,
  REST_MINUTES,
  restDespair,
  STORAGE_SLOTS,
  travelCost,
  vehicleDef,
} from '../core/engine';
import { chancePercent, maxHp } from '../core/rules';
import { canEnterShop } from '../core/shop';
import type { BaseActionId, Command, Content, RunState } from '../core/types';
import type { CmdIcon } from './art/cmdIcons';
import { PLAN_NAME } from './plan';
import type { Room } from './rooms';

/** タイルから開く画面 */
export type TilePanel = 'quest' | 'mates' | 'craft' | 'kitchen' | 'storage' | 'modify' | 'escape';
export interface Tile {
  icon: CmdIcon;
  label: string;
  /** 下の行（1行か2行） */
  sub: string[];
  disabled?: boolean;
  /** 黒いタイル：いま、いちばんすすめる行動 */
  primary?: boolean;
  /** 1行ぜんぶを使う */
  wide?: boolean;
  run: { cmd: Command } | { panel: TilePanel };
}

/** 部屋を切り替えるボタンの名前 */
export const ROOM_TABS: Record<Room, string> = { living: '居間', back: '奥の部屋', garage: 'ガレージ' };

/** かかる時間と絶望値。長い時間は「6時間」のように書く */
const cost = (minutes: number, despair: number): string => `${minutes >= 120 ? `${minutes / 60}時間` : `${minutes}分`}・絶望+${despair}`;
/** 「部品 2／5」を、タイルに入る短さにする */
const parts = (s: RunState, c: Content): string => `部品${partsCount(s, c)}`;

function baseTile(s: RunState, c: Content, id: BaseActionId, icon: CmdIcon, label: string, extra: string[], short: string): Tile {
  const def = BASE_ACTIONS[id];
  const ok = canBaseAction(s, c, id).ok;
  return { icon, label, sub: ok ? [cost(def.minutes, def.despair), ...extra] : [short], disabled: !ok, run: { cmd: { type: 'baseAction', action: id } } };
}

/** 次の部品までに1回の行動が、もう済んでいる時の言い方 */
const USED = '次の部品のあとで';

/** 拠点の部屋のタイル */
export function roomTiles(s: RunState, c: Content, room: Room): Tile[] {
  if (room === 'living') {
    const stages = availableQuestStages(s, c);
    const mates = presentCompanions(s);
    const only = mates.length === 1 ? mates[0] : undefined;
    const sleep = canRest(s, c);
    const bleeding = canBaseAction(s, c, 'tend').ok;
    const allParts = s.parts.length >= c.parts.length;
    return [
      ...(bleeding
        ? [
            {
              icon: 'bandage',
              label: '傷口を縛る',
              sub: [`${BASE_ACTIONS.tend.minutes}分・${(s.materials['cloth'] ?? 0) > 0 ? '布−1' : '布がないので体力−1'}・失血が止まる`],
              primary: true,
              wide: true,
              run: { cmd: { type: 'baseAction', action: 'tend' } },
            } satisfies Tile,
          ]
        : []),
      {
        icon: 'flag',
        label: PLAN_NAME,
        sub: [`${parts(s, c)}${stages.length ? `・行き先${stages.length}つ` : ''}`],
        primary: stages.length > 0 && !allParts && !bleeding,
        run: { panel: 'quest' },
      },
      {
        icon: 'bed',
        label: '休む',
        sub: [sleep.ok ? cost(REST_MINUTES, restDespair(s)) : bleeding ? '失血で眠れない' : '感染で眠れない'],
        disabled: !sleep.ok,
        run: { cmd: { type: 'rest' } },
      },
      baseTile(s, c, 'news', 'radio', 'ニュース', [], USED),
      only
        ? { icon: 'people', label: '仲間', sub: [`${companionDef(c, only.id).name}と話す${only.talked ? '（済）' : ''}`], run: { cmd: { type: 'talk', companionId: only.id } } }
        : { icon: 'people', label: '仲間', sub: [mates.length ? mates.map((x) => companionDef(c, x.id).name).join('・') : '同行者なし'], disabled: !mates.length, run: { panel: 'mates' } },
    ];
  }
  if (room === 'back')
    return [
      { icon: 'hammer', label: '作業台', sub: ['道具を作る'], run: { panel: 'craft' } },
      { icon: 'pot', label: '料理', sub: ['30分・絶望+1', `食材${s.materials['food'] ?? 0}・水${s.materials['water'] ?? 0}`], run: { panel: 'kitchen' } },
      baseTile(s, c, 'bath', 'bath', '入浴', ['精神が回復'], s.base.used.includes('bath') ? USED : '断水'),
      { icon: 'box', label: '物置', sub: [`${s.base.storage.length}/${STORAGE_SLOTS}`], run: { panel: 'storage' } },
      baseTile(
        s,
        c,
        'barricade',
        'boards',
        `補強 ${s.base.barricade}/${BARRICADE_MAX}`,
        [barricadeCost(c)],
        s.base.barricade >= BARRICADE_MAX ? '補強ずみ' : `${barricadeCost(c)}が必要`,
      ),
    ];
  const mods = s.knownRecipes.filter((id) => isModRecipe(c, id)).length;
  const fix = canRepair(s, c);
  return [
    {
      icon: 'wrench',
      label: '車を直す',
      sub: s.vehicle.repaired ? ['直った'] : fix.ok ? [`${repairMinutes(s, c)}分`, `成功率${repairChance(s, c)}%`] : [parts(s, c)],
      primary: fix.ok,
      disabled: !fix.ok,
      run: { cmd: { type: 'repair' } },
    },
    { icon: 'gear', label: '車の改造', sub: [mods ? `作れる物${mods}種` : '作り方が不明'], disabled: !mods, run: { panel: 'modify' } },
    { icon: 'car', label: '脱出', sub: [s.vehicle.repaired ? 'ルートを選ぶ' : '修理が必要'], primary: s.vehicle.repaired, disabled: !s.vehicle.repaired, run: { panel: 'escape' } },
  ];
}

/** エリアの行動のタイル。移動と帰り道は、地図にまとめてある */
export function areaTiles(s: RunState, c: Content): Tile[] {
  const stages = availableQuestStages(s, c);
  const here = stages.filter((st) => st.stage.area === s.locationId);
  const one = here.length === 1 ? here[0] : undefined;
  const lowHp = s.player.hp <= Math.floor(maxHp(s, c) * 0.3);
  const path: Tile = one
    ? {
        icon: 'flag',
        label: one.sub ? '寄り道' : '活路',
        // 行き先の名前は長いことがあるので、1行に1つ
        sub: [one.stage.label, `${QUEST_SCENE_MINUTES}分${one.stage.boss ? '・活路をふさぐ者' : ''}`, ...(lowHp ? ['体力が少ない'] : [])],
        primary: true,
        run: { cmd: { type: 'questDepart', questId: one.questId, stageId: one.stage.id } },
      }
    : {
        icon: 'flag',
        label: '活路',
        sub: [here.length ? `ここに${here.length}つ` : stages.length ? `行き先${stages.length}つ` : s.parts.length >= c.parts.length ? '部品はそろった' : 'まだ見えない'],
        primary: here.length > 0,
        run: { panel: 'quest' },
      };
  return [
    { icon: 'search', label: '探索', sub: [cost(EXPLORE_MINUTES, exploreDespair(s))], primary: here.length === 0, run: { cmd: { type: 'explore' } } },
    path,
    ...(canEnterShop(s, c) ? [{ icon: 'shop', label: c.shop.shopName, sub: ['物々交換', `貸し${s.shop.credit}`], run: { cmd: { type: 'shop', action: 'enter' } } } satisfies Tile] : []),
  ];
}

/** 地図の「拠点へ帰る」。拠点にいる時は null */
export function homeButton(s: RunState, c: Content): { sub: string; ok: boolean } | null {
  if (s.locationId === 'base') return null;
  if (s.phase !== 'area') return { sub: 'いまは動けない', ok: false };
  const home = travelCost(s, c, 'base');
  return home ? { sub: cost(home.minutes, home.despair), ok: true } : { sub: '道がふさがれている', ok: false };
}

/** 部屋の切り替えに付ける「！」：車を直せる・脱出できる（ガレージ）、失血を止められる（居間） */
export function roomMark(s: RunState, c: Content, room: Room): boolean {
  if (room === 'garage') return s.vehicle.repaired || canRepair(s, c).ok;
  return room === 'living' && canBaseAction(s, c, 'tend').ok;
}

/** 車の改造のレシピか（作業台ではなく、ガレージの「車の改造」に出す） */
export const isModRecipe = (c: Content, rid: string): boolean => byId(c.items, byId(c.recipes, rid).resultItemId).category === 'vehicle';

const barricadeCost = (c: Content): string => BARRICADE_COST.map((m) => `${byId(c.materials, m.materialId).name}${m.qty}`).join('、');
const repairChance = (s: RunState, c: Content): number => chancePercent(repairMod(s, c), vehicleDef(s, c).repairTarget);
