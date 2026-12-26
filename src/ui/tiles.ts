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
  choiceAvailable,
  choiceCheckMod,
  EXPLORE_MINUTES,
  exploreDespair,
  partsCount,
  QUEST_SCENE_MINUTES,
  repairMinutes,
  repairMod,
  REST_MINUTES,
  restDespair,
  STORAGE_SLOTS,
  traitOffer,
  travelCost,
  vehicleDef,
  visibleChoices,
} from '../core/engine';
import { checkTarget, nightDanger } from '../core/raid';
import { chancePercent, LEVEL_RECOVER, maxHp, STAT_CAP } from '../core/rules';
import { canEnterShop } from '../core/shop';
import { type BaseActionId, type Command, type Content, type RunState, type Stat, STATS } from '../core/types';
import type { CmdIcon } from './art/cmdIcons';
import { PLAN_NAME } from './plan';
import type { Room } from './rooms';

export const STAT_NAME: Record<Stat, string> = { STR: '筋力', AGI: '敏捷', INT: '知力', PER: '感覚', WIL: '意志', CHA: '魅力' };

/** タイルから開く画面 */
export type TilePanel = 'clues' | 'quest' | 'mates' | 'craft' | 'kitchen' | 'storage' | 'modify' | 'escape' | 'trade';
export interface Tile {
  icon?: CmdIcon;
  /** アイコンの代わりに出す絵（店の品物） */
  img?: string;
  /** 描き直しのあとも同じタイルを選んでおくための名前。なければアイコンの名前 */
  key?: string;
  label: string;
  /** 下の行（1行か2行） */
  sub: string[];
  disabled?: boolean;
  /** 黒いタイル：いま、いちばんすすめる行動 */
  primary?: boolean;
  /** 1行ぜんぶを使う */
  wide?: boolean;
  /** 3列の中で、半分の幅を使う */
  half?: boolean;
  run: { cmd: Command } | { panel: TilePanel } | { do: () => void };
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
    const danger = nightDanger(s, c, REST_MINUTES);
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
        sub: sleep.ok ? [cost(REST_MINUTES, restDespair(s)), ...(danger ? [`危なさ：${danger.level}`] : [])] : [bleeding ? '失血で眠れない' : '感染で眠れない'],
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
      baseTile(s, c, 'bath', 'bath', '入浴', ['精神+4・水+1'], s.base.used.includes('bath') ? USED : '断水'),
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

/** 出来事と活路の選択肢のタイル。下の行には、成功率か、いる物だけを書く */
export function choiceTiles(s: RunState, c: Content): Tile[] {
  return visibleChoices(s, c).map((ch): Tile => {
    const ok = choiceAvailable(s, c, ch);
    const check = ch.kind === 'check' ? ch.check : undefined;
    // 「［要：〇〇］」のかっこは外す。もう持っていれば「✓」
    const need = ch.kind === 'locked' ? (ch.lock?.label ?? '').replace(/^［|］$/g, '') : '';
    return {
      icon: check ? 'dice' : ch.kind === 'locked' ? 'key' : /^「|話しかけ|声をかけ|誘う/.test(ch.label) ? 'talk' : 'step',
      key: `choice:${ch.id}`,
      label: ch.label,
      sub: check ? [`${STAT_NAME[check.stat]}・成功率${chancePercent(choiceCheckMod(s, c, ch), checkTarget(s, c, ch))}%`] : need ? [ok ? need.replace('要：', '✓ ') : need] : [],
      disabled: !ok,
      run: { cmd: { type: 'choose', choiceId: ch.id } },
    };
  });
}

/** レベルアップで選べるもののタイル：特性は1行ずつ、能力値は3列、回復は最後 */
export function levelTiles(s: RunState, c: Content): Tile[] {
  const p = s.player;
  return [
    ...traitOffer(s, c).map(
      (t): Tile => ({
        icon: 'star',
        key: `trait:${t.id}`,
        label: `特性：${t.name}${t.characterId ? '（専用）' : ''}`,
        sub: [t.description],
        primary: true,
        wide: true,
        run: { cmd: { type: 'levelUp', choice: 'trait', traitId: t.id } },
      }),
    ),
    ...STATS.map(
      (st): Tile => ({
        key: `stat:${st}`,
        label: `${STAT_NAME[st]} +1`,
        sub: [`いま ${p.stats[st]}/${STAT_CAP}${p.stats[st] >= STAT_CAP ? '（上限）' : ''}`],
        disabled: p.stats[st] >= STAT_CAP,
        run: { cmd: { type: 'levelUp', choice: st } },
      }),
    ),
    { icon: 'heart', label: `体力を${LEVEL_RECOVER}回復`, sub: [`いま ${p.hp}/${maxHp(s, c)}`], half: true, run: { cmd: { type: 'levelUp', choice: 'hp' } } },
    { icon: 'mind', label: `精神力を${LEVEL_RECOVER}回復`, sub: [`いま ${p.mind}/${p.mindMax}`], half: true, run: { cmd: { type: 'levelUp', choice: 'mind' } } },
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

/** 八木質店に入ったところ。品物のやりとりは、「取引する」で開く専用の画面でする（GDD C86） */
export function shopTiles(s: RunState): Tile[] {
  return [
    { icon: 'trade', label: '取引する', sub: [`帳面の貸し ${s.shop.credit}`], primary: true, run: { panel: 'trade' } },
    { icon: 'step', label: '店を出る', sub: [], run: { cmd: { type: 'shop', action: 'leave' } } },
  ];
}
