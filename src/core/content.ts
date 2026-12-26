/**
 * data/ のJSONを読み込み、型付きのコンテンツとしてまとめる。
 * JSONの形が正しいことは scripts/validate-data.mjs とテストで確かめる。
 */
import characters from '../../data/characters/characters.json';
import companions from '../../data/companions/companions.json';
import companionEvents from '../../data/events/companions.json';
import truthEvents from '../../data/events/truth.json';
import fragments from '../../data/fragments/fragments.json';
import levelTraits from '../../data/traits/level_traits.json';
import conditions from '../../data/conditions/conditions.json';
import endings from '../../data/endings/endings.json';
import enemies from '../../data/enemies/enemies.json';
import escapeData from '../../data/escape/escape.json';
import highwayEvents from '../../data/events/highway.json';
import hospitalEvents from '../../data/events/hospital.json';
import humanEvents from '../../data/events/humans.json';
import industrialEvents from '../../data/events/industrial.json';
import rainEvents from '../../data/events/rain.json';
import resEvents from '../../data/events/residential.json';
import riverEvents from '../../data/events/river.json';
import callEvents from '../../data/events/calls.json';
import raidEvents from '../../data/events/raids.json';
import shadeEvents from '../../data/events/shades.json';
import schoolEvents from '../../data/events/school.json';
import shopEvents from '../../data/events/shopping.json';
import stationEvents from '../../data/events/station.json';
import items from '../../data/items/items.json';
import locations from '../../data/locations/locations.json';
import prologue from '../../data/text/prologue.json';
import materials from '../../data/materials/materials.json';
import qBus from '../../data/quests/q_bus.json';
import qDelivery from '../../data/quests/q_delivery.json';
import garage from '../../data/quests/q_garage.json';
import qFactory from '../../data/quests/q_factory.json';
import qFather from '../../data/quests/q_father.json';
import qGas from '../../data/quests/q_gas.json';
import qHospital from '../../data/quests/q_hospital.json';
import qRiver from '../../data/quests/q_river.json';
import qSchool from '../../data/quests/q_school.json';
import qStation from '../../data/quests/q_station.json';
import recipes from '../../data/recipes/recipes.json';
import shopData from '../../data/shop/shop.json';
import combatText from '../../data/text/combat.json';
import story from '../../data/text/story.json';
import world from '../../data/world_changes/world_changes.json';
import type {
  CalamityDef,
  CharacterDef,
  CompanionDef,
  ConditionDef,
  Content,
  EndingDef,
  EnemyDef,
  EscapeRouteDef,
  EventDef,
  FragmentDef,
  ItemDef,
  LevelTraitDef,
  LocationDef,
  LootPoolDef,
  MaterialDef,
  PartDef,
  QuestDef,
  RaidDef,
  RecipeDef,
  ShopDef,
  VehicleDef,
  WorldChangeDef,
} from './types';

function as<T>(value: unknown): T {
  return value as T;
}

/** クエストのファイル（部品の順に並べる必要はない。抽選は部品ごとに行う） */
const QUEST_FILES = [garage, qHospital, qDelivery, qBus, qGas, qStation, qSchool, qFactory, qRiver, qFather];

export const CONTENT: Content = {
  characters: as<CharacterDef[]>(characters),
  items: as<ItemDef[]>(items),
  materials: as<MaterialDef[]>(materials),
  recipes: as<RecipeDef[]>(recipes),
  conditions: as<ConditionDef[]>(conditions),
  enemies: as<EnemyDef[]>(enemies),
  events: [
    ...as<EventDef[]>(resEvents),
    ...as<EventDef[]>(shadeEvents),
    ...as<EventDef[]>(callEvents),
    ...as<EventDef[]>(raidEvents),
    ...as<EventDef[]>(shopEvents),
    ...as<EventDef[]>(stationEvents),
    ...as<EventDef[]>(humanEvents),
    ...as<EventDef[]>(schoolEvents),
    ...as<EventDef[]>(industrialEvents),
    ...as<EventDef[]>(riverEvents),
    ...as<EventDef[]>(hospitalEvents),
    ...as<EventDef[]>(highwayEvents),
    ...as<EventDef[]>(rainEvents),
    ...as<EventDef[]>(companionEvents),
    ...as<EventDef[]>(truthEvents),
    ...QUEST_FILES.flatMap((f) => as<EventDef[]>(f.events)),
    ...as<EventDef[]>(escapeData.events),
  ],
  quests: QUEST_FILES.map((f) => as<QuestDef>(f.quest)),
  parts: as<PartDef[]>(world.parts),
  locations: as<LocationDef[]>(locations.locations),
  lootPools: as<LootPoolDef[]>(locations.lootPools),
  worldChanges: as<WorldChangeDef[]>(world.worldChanges),
  calamities: as<CalamityDef[]>(world.calamities),
  endings: as<EndingDef[]>(endings),
  vehicles: as<VehicleDef[]>(escapeData.vehicles),
  escapeRoutes: as<EscapeRouteDef[]>(escapeData.routes),
  raid: as<RaidDef>(escapeData.raid),
  companions: as<CompanionDef[]>(companions),
  fragments: as<FragmentDef[]>(fragments),
  levelTraits: as<LevelTraitDef[]>(levelTraits),
  shop: as<ShopDef>(shopData),
  combatText: as<Content['combatText']>(combatText),
  text: as<Content['text']>({ ...story, prologue }),
};

/** id から定義を引く。見つからなければ例外（データの不備はすぐ分かるように） */
export function byId<T extends { id: string }>(list: readonly T[], id: string): T {
  const found = list.find((x) => x.id === id);
  if (!found) throw new Error(`定義が見つかりません: ${id}`);
  return found;
}
